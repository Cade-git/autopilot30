import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { GET as googleDone } from "@/app/api/auth/callback/route";
import { GET as googleStart } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { GET as barcode } from "@/app/api/foods/barcode/[code]/route";
import { GET as exportData } from "@/app/api/export/route";
import { GET as search } from "@/app/api/foods/search/route";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { GET as link } from "@/app/r/[code]/route";
import { clearFoodSearchCache } from "@/lib/foods/search";
import { creatorCode, REF_COOKIE } from "@/lib/referral";
import { proxy } from "@/proxy";
import { FakeStripe, nowSeconds } from "./fakeStripe";
import type { FakeSub } from "./fakeStripe";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
let stripe: FakeStripe;
/** Requests to USDA and Open Food Facts, and what they answer. */
let asked: string[] = [];
let foods: (url: string) => Response | Promise<Response>;

const post = (path: string, body: unknown) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });
const query = async <T,>(sql: string) => (await supabase.pg.query<T>(sql)).rows;

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar.clear();
  asked = [];
  foods = () => { throw new TypeError("offline"); };
  stripe = new FakeStripe();
  clearFoodSearchCache();
  await supabase.pg.exec("truncate public.creators, public.creator_attributions, public.food_cache, public.attempts");
  supabase.down = false;
  supabase.sent.length = 0;
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://site.test",
    STRIPE_SECRET_KEY: "sk_test_x", STRIPE_PRICE_YEARLY: "price_year", STRIPE_PRICE_MONTHLY: "price_month", STRIPE_WEBHOOK_SECRET: "whsec_x", TEST_CHECKOUT: "", USDA_FDC_API_KEY: "",
  })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith(SUPABASE)) return supabase.fetch(input, init);
    if (url.startsWith("https://api.stripe.com")) return stripe.fetch(input, init);
    asked.push(url);
    return foods(url);
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("creator links", () => {
  const open = (code: string, cookie = "") => link(new NextRequest("http://site.test/r/x", { headers: { cookie } }), { params: Promise.resolve({ code }) });

  it("remember the creator for 30 days and always land on the home page", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await open("Maddox");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.cookies.get(REF_COOKIE)).toMatchObject({ value: "maddox", maxAge: 2_592_000, httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    for (const bad of ["x", "//evil.test", "a b", "a;b=c", "<script>", "a".repeat(33), "%0d%0aSet-Cookie"]) {
      const r = await open(bad);
      expect(r.headers.get("location"), bad).toBe("/");
      expect(r.headers.get("set-cookie"), bad).toBeNull();
    }
    for (const bad of [null, undefined, 5, {}, ["maddox"]]) expect(creatorCode(bad)).toBeNull();
  });

  it("keep the credit with whoever came first, until that runs out", async () => {
    expect((await open("jo", `${REF_COOKIE}=maddox`)).headers.get("set-cookie")).toBeNull();
    const again = await proxy(new NextRequest("https://site.test/?ref=jo", { headers: { cookie: `${REF_COOKIE}=maddox` } }));
    expect(again.cookies.get(REF_COOKIE)).toBeUndefined(); // not even renewed: 30 days from the first visit
    expect((await open("jo", `${REF_COOKIE}=<junk>`)).cookies.get(REF_COOKIE)?.value).toBe("jo");
  });

  it("work as ?ref= too, on any page", async () => {
    const visit = async (path: string) => (await proxy(new NextRequest(`https://site.test${path}`))).cookies.get(REF_COOKIE)?.value;
    expect(await visit("/?ref=MADDOX")).toBe("maddox");
    expect(await visit("/?film=0&ref=jo_1")).toBe("jo_1");
    expect(await visit("/demo?ref=maddox")).toBe("maddox");
    for (const path of ["/", "/?ref=", "/?ref=a%20b", "/api/export?ref=maddox"]) expect(await visit(path)).toBeUndefined();
  });
});

const hook = async (type: string, object: object) => {
  const body = JSON.stringify({ type, livemode: true, data: { object } });
  const t = nowSeconds();
  const v1 = createHmac("sha256", "whsec_x").update(`${t}.${body}`).digest("hex");
  return (await webhook(new Request("http://site.test/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${v1}` } }))).status;
};
interface Line { kind: string; creator_code: string; amount_cents: number; share_bps: number | null }
const ledger = () => query<Line>("select kind, creator_code, amount_cents, share_bps from public.creator_attributions order by id");
const payouts = () => query<Record<string, unknown>>("select * from public.creator_payouts order by creator_code");
const buyer = (creator_code?: string): FakeSub => stripe.addSub({ metadata: { product: "autopilot30", ...(creator_code && { creator_code }) } });

describe("creator checkout", () => {
  const buy = async (interval = "yearly") => (await (await checkout(post("/api/checkout", { interval }))).json() as { url: string }).url;
  let n = 0;
  beforeEach(async () => {
    expect((await signup(post("/api/auth/signup", { email: `buyer${++n}@example.com`, password: "long enough" }))).status).toBe(200);
  });

  it("puts the creator on the payment page and on the subscription", async () => {
    jar.set(REF_COOKIE, "maddox");
    await buy();
    expect(stripe.lastSession().metadata).toMatchObject({ creator_code: "maddox", plan: "yearly", product: "autopilot30" });
    expect(stripe.lastSession().subMetadata).toMatchObject({ creator_code: "maddox" });
  });

  it("sends no code without a creator or with a forged cookie", async () => {
    await buy();
    jar.set(REF_COOKIE, "x]=1&evil");
    await buy();
    expect(stripe.sessions.size).toBe(1);
    expect(stripe.lastSession().metadata).not.toHaveProperty("creator_code");
  });

  it("credits whoever sent the sign-up, on a device that never saw the link", async () => {
    jar.set(REF_COOKIE, "maddox");
    expect((await signup(post("/api/auth/signup", { email: `sent${n}@example.com`, password: "long enough" }))).status).toBe(200);
    jar.set(REF_COOKIE, "jo"); // another device, another link
    await buy();
    expect(stripe.lastSession().metadata).toMatchObject({ creator_code: "maddox" });
    jar.delete(REF_COOKIE);
    await buy();
    expect(stripe.sessions.size).toBe(1); // the same page stays good
  });

  it("credits the newest link, and never leaves two payable pages", async () => {
    jar.set(REF_COOKIE, "maddox");
    const first = await buy();
    expect(await buy()).toBe(first);
    jar.set(REF_COOKIE, "jo");
    expect(await buy()).not.toBe(first);
    expect([...stripe.sessions.values()].map((s) => [s.status, s.metadata.creator_code])).toEqual([["expired", "maddox"], ["open", "jo"]]);
    jar.delete(REF_COOKIE); // on another device: the page that is open stays good
    await buy();
    expect(stripe.sessions.size).toBe(2);
  });
});

describe("sign-up attribution", () => {
  const people = () => query<{ email: string; ref_code: string }>("select p.email, a.ref_code from public.signup_attributions a join public.profiles p using (user_id) order by a.created_at");
  const join = async (email: string) => (await signup(post("/api/auth/signup", { email, password: "long enough", ref: "forged" }))).status;
  beforeEach(() => supabase.clear());

  it("is written when a free account is made, from the cookie only", async () => {
    expect(await join("nobody@example.com")).toBe(200);
    expect(await people()).toEqual([]);
    jar.set(REF_COOKIE, "maddox");
    expect(await join("free@example.com")).toBe(200);
    expect(await people()).toEqual([{ email: "free@example.com", ref_code: "maddox" }]);
    jar.set(REF_COOKIE, "<script>");
    expect(await join("junk@example.com")).toBe(200);
    expect(await people()).toHaveLength(1);
    expect(await query("select creator_code, signups::int from public.creator_signups")).toEqual([{ creator_code: "maddox", signups: 1 }]);
  });

  it("works for new Google accounts, and never for one that existed before", async () => {
    const google = async (email: string) => (await googleStart(new Request("http://site.test/api/auth/google")), googleDone)(new Request(`http://site.test/api/auth/callback?code=${await supabase.google(email)}`));
    expect(await join("old@example.com")).toBe(200);
    await supabase.pg.exec("update public.profiles set created_at = now() - interval '1 day'");
    jar.set(REF_COOKIE, "maddox");
    await google("old@example.com");
    expect(await people()).toEqual([]);
    await google("new@example.com");
    jar.set(REF_COOKIE, "jo");
    await google("new@example.com");
    expect(await people()).toEqual([{ email: "new@example.com", ref_code: "maddox" }]);
  });

  it("never stands in the way of signing up, even before its migration has run", async () => {
    jar.set(REF_COOKIE, "maddox");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await supabase.pg.exec("alter function public.record_signup_ref(uuid, text) rename to gone");
    expect(await join("free@example.com")).toBe(200);
    await supabase.pg.exec("alter function public.gone(uuid, text) rename to record_signup_ref");
  });

  it("shows people their own credit only, and lets nobody write it", async () => {
    jar.set(REF_COOKIE, "maddox");
    await join("a@example.com");
    const file = await (await exportData(new Request("http://site.test/api/export"))).json() as { referredBy: string };
    expect(file.referredBy).toBe("maddox");
    const tokenOf = async (email: string) => {
      const res = await supabase.fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: "sb_publishable_x" }, body: JSON.stringify({ email, password: "long enough" }) });
      return (await res.json() as { access_token: string }).access_token;
    };
    jar.set(REF_COOKIE, "jo");
    await join("b@example.com");
    const token = await tokenOf("b@example.com");
    expect(await supabase.as(token, "select ref_code from public.signup_attributions")).toEqual([{ ref_code: "jo" }]);
    for (const sql of ["update public.signup_attributions set ref_code = 'me2'", "delete from public.signup_attributions", "select * from public.creator_signups", "select public.record_signup_ref(auth.uid(), 'me2')", "select public.get_signup_ref(auth.uid())"]) {
      await expect(supabase.as(token, sql), sql).rejects.toThrow(/permission denied/);
    }
    await expect(supabase.as(null, "select * from public.signup_attributions")).rejects.toThrow(/permission denied/);
  });
});

describe("creator ledger", () => {
  beforeEach(() => supabase.pg.exec("insert into public.creators (code, name, share_bps) values ('maddox', 'Maddox', 2000)"));

  it("counts a sale once, however often and through whichever event it arrives", async () => {
    const invoice = stripe.bill(buyer("maddox"));
    const session = { id: "cs_1", customer: "cus_other", invoice: invoice.id, metadata: { creator_code: "maddox" } };
    expect(await hook("checkout.session.completed", session)).toBe(200);
    expect(await hook("checkout.session.completed", session)).toBe(200);
    expect(await hook("invoice.paid", { id: invoice.id, customer: "cus_other" })).toBe(200);
    expect(await ledger()).toEqual([{ kind: "conversion", creator_code: "maddox", amount_cents: 3999, share_bps: 2000 }]);
  });

  it("follows renewals, partial and full refunds and lost disputes", async () => {
    const sub = buyer("maddox");
    const first = stripe.bill(sub);
    const renewal = stripe.bill(sub, "subscription_cycle", 1299);
    await hook("invoice.paid", { id: first.id });
    await hook("invoice.paid", { id: renewal.id });
    const charge = stripe.refund(first, 1000);
    await hook("charge.refunded", { id: charge });
    stripe.refund(first, 2999);
    stripe.refund(first, 5, "failed");
    await hook("charge.refunded", { id: charge });
    await hook("charge.dispute.closed", { id: stripe.dispute(renewal, 1299, "won") });
    await hook("charge.dispute.closed", { id: stripe.dispute(renewal, 1299, "lost") });
    expect((await ledger()).map((l) => [l.kind, l.amount_cents])).toEqual([["conversion", 3999], ["renewal", 1299], ["refund", -1000], ["refund", -2999], ["dispute", -1299]]);
    expect((await payouts())[0]).toMatchObject({ creator_code: "maddox", new_subscribers: 1, renewals: 1, paid_cents: 5298, returned_cents: 5298, net_cents: 0, owed_cents: "0" });
  });

  it("logs the payment first when its refund arrives first", async () => {
    const invoice = stripe.bill(buyer("maddox"));
    await hook("charge.refunded", { id: stripe.refund(invoice, 3999) });
    await hook("invoice.paid", { id: invoice.id });
    expect((await ledger()).map((l) => [l.kind, l.amount_cents])).toEqual([["conversion", 3999], ["refund", -3999]]);
  });

  it("works out what is owed, and a new share only counts from then on", async () => {
    await hook("invoice.paid", { id: stripe.bill(buyer("maddox")).id });
    expect((await payouts())[0]).toMatchObject({ creator_name: "Maddox", net_cents: 3999, owed_cents: "800" });
    await supabase.pg.exec("update public.creators set share_bps = 5000");
    expect((await payouts())[0].owed_cents).toBe("800");
    await hook("invoice.paid", { id: stripe.bill(buyer("new-creator")).id });
    expect((await payouts()).at(-1)).toMatchObject({ creator_code: "new-creator", net_cents: 3999, owed_cents: null });
    await supabase.pg.exec("insert into public.creators (code, name, share_bps) values ('new-creator', 'New', 1000)");
    expect((await payouts()).at(-1)!.owed_cents).toBe("400");
  });

  it("leaves out organic sales, free invoices, other products, test money and strangers' ids", async () => {
    await hook("invoice.paid", { id: stripe.bill(buyer()).id });
    await hook("invoice.paid", { id: stripe.bill(buyer("maddox"), "subscription_create", 0).id });
    await hook("invoice.paid", { id: stripe.bill(stripe.addSub({ metadata: { product: "other", creator_code: "maddox" } })).id });
    for (const id of ["in_unknown", "../customers", "", 5, null]) expect(await hook("invoice.paid", { id })).toBe(200);
    expect(await hook("charge.refunded", { id: "ch_unknown" })).toBe(200);
    expect(await ledger()).toEqual([]);
    const test = stripe.bill(buyer("maddox"));
    test.livemode = false;
    await hook("invoice.paid", { id: test.id });
    expect(await ledger()).toHaveLength(1);
    expect(await payouts()).toEqual([]);
  });

  it("asks Stripe to send the event again when something is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const invoice = stripe.bill(buyer("maddox"));
    stripe.down = true;
    expect(await hook("invoice.paid", { id: invoice.id })).toBe(503);
    stripe.down = false;
    supabase.down = true;
    expect(await hook("invoice.paid", { id: invoice.id })).toBe(503);
    supabase.down = false;
    expect(await hook("invoice.paid", { id: invoice.id })).toBe(200);
    expect(await ledger()).toHaveLength(1);
  });

  it("is closed to everybody who signs in or doesn't, like the food cache", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const thing of ["creators", "creator_attributions", "creator_payouts", "food_cache"]) {
        await expect(supabase.pg.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(`select * from public.${thing}`); }), `${role} ${thing}`).rejects.toThrow(/permission denied/);
      }
      for (const call of ["log_creator_entry('{}')", "get_cached_foods('q:x')", "cache_foods('q:x', '[]', 5)"]) {
        await expect(supabase.pg.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(`select public.${call}`); }), `${role} ${call}`).rejects.toThrow(/permission denied/);
      }
    }
    const open = await query("select relname from pg_class where relname in ('creators', 'creator_attributions', 'food_cache') and not relrowsecurity");
    expect(open).toEqual([]);
  });
});

const product = { code: "3017624010701", product_name: "Nutella", brands: "Ferrero", serving_size: "15 g", image_url: "https://images.example/x.jpg", nutriments: { "energy-kcal_serving": 81, proteins_serving: 1, carbohydrates_serving: 8.6, fat_serving: 4.6, "energy-kcal_100g": 539 } };
const usda = { foods: [{ fdcId: 1, description: "Skyr plain", servingSize: 100, servingSizeUnit: "g", foodNutrients: [{ nutrientId: 1008, value: 63 }, { nutrientNumber: "203", value: 11 }] }] };
const working = (url: string) => Response.json(url.includes("nal.usda.gov") ? usda : url.includes("/api/v2/product/") ? { status: 1, code: product.code, product } : { hits: [] });
const find = async (q: string) => {
  const res = await search(new Request(`http://site.test/api/foods/search?q=${encodeURIComponent(q)}`));
  return { res, names: ((await res.json()) as { foods: { name: string }[] }).foods.map((f) => f.name) };
};
const scan = (code: string) => barcode(new Request("http://site.test/x"), { params: Promise.resolve({ code }) });

describe("shared food cache", () => {
  it("asks the food databases once a day for all servers", async () => {
    foods = working;
    expect((await find("Skyr")).names).toContain("Skyr plain");
    expect(asked).toHaveLength(2);
    clearFoodSearchCache(); // another server
    const again = await find("  sKYr ");
    expect(again.names).toContain("Skyr plain");
    expect(again.res.headers.get("cache-control")).toContain("s-maxage=86400");
    expect(asked).toHaveLength(2);
    const [row] = await query<{ hours: number; key: string }>("select key, extract(epoch from expires_at - now()) / 3600 as hours from public.food_cache");
    expect(row.key).toBe("q:skyr");
    expect(Number(row.hours)).toBeCloseTo(24, 1);
    await supabase.pg.exec("update public.food_cache set expires_at = now() - interval '1 second'");
    clearFoodSearchCache();
    await find("skyr");
    expect(asked).toHaveLength(4);
  });

  it("turns a rush for the same food into one request", async () => {
    foods = async (url) => { await new Promise((r) => setTimeout(r, 20)); return working(url); };
    const all = await Promise.all(Array.from({ length: 50 }, () => find("skyr")));
    expect(all.every((a) => a.names.includes("Skyr plain"))).toBe(true);
    expect(asked).toHaveLength(2);
  });

  it("stays under the food databases' limits, whatever people search for", async () => {
    foods = working;
    for (let i = 0; i < 40; i++) expect((await find(`skyr ${i}`)).res.status).toBe(200);
    expect(asked.filter((u) => u.includes("nal.usda.gov"))).toHaveLength(25);
    expect(asked.filter((u) => u.includes("search.openfoodfacts"))).toHaveLength(9);
  });

  it("does not keep an outage, and works without the database", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await find("banana")).names).toContain("Banana"); // from our own list
    expect(await query("select 1 from public.food_cache")).toEqual([]);
    foods = (url) => (url.includes("openfoodfacts") ? new Response("", { status: 500 }) : working(url));
    await find("skyr");
    const [half] = await query<{ minutes: number }>("select extract(epoch from expires_at - now()) / 60 as minutes from public.food_cache");
    expect(Number(half.minutes)).toBeCloseTo(30, 0);
    foods = working;
    supabase.down = true;
    clearFoodSearchCache();
    expect((await find("skyr")).names).toContain("Skyr plain");
  });
});

describe("barcode lookup", () => {
  it("gives the food with its licence and without photos, then from the cache", async () => {
    foods = working;
    const res = await scan("3017624010701");
    expect(res.status).toBe(200);
    const body = await res.json() as { food: object; attribution: { text: string; licenseUrl: string } };
    expect(body.food).toMatchObject({ name: "Nutella", brand: "Ferrero", calories: 81, servingSize: "15 g", source: "off" });
    expect(body.attribution.text).toContain("ODbL");
    expect(body.attribution.licenseUrl).toMatch(/^https:\/\/opendatacommons.org/);
    expect(JSON.stringify(body)).not.toMatch(/image|\.jpg/);
    expect(asked[0]).not.toMatch(/image/);
    clearFoodSearchCache();
    expect((await scan("3017624010701")).status).toBe(200);
    expect(asked).toHaveLength(1);
  });

  it("refuses what isn't a barcode without asking anybody", async () => {
    for (const bad of ["123", "123456789012345", "abcdefgh", "../../x", "1234567a"]) expect((await scan(bad)).status, bad).toBe(400);
    expect(asked).toEqual([]);
  });

  it("tells an unknown product from an outage, and never says 0 kcal for missing facts", async () => {
    foods = () => Response.json({ status: 0, code: "00000017" });
    expect((await scan("00000017")).status).toBe(404);
    foods = () => new Response("", { status: 404 });
    expect((await scan("00000018")).status).toBe(404);
    foods = () => Response.json({ status: 1, product: { ...product, nutriments: {} } });
    expect((await scan("00000019")).status).toBe(404);
    foods = () => new Response("", { status: 503 });
    expect((await scan("00000020")).status).toBe(503);
    expect(await query("select key from public.food_cache where key = 'b:00000020'")).toEqual([]);
  });
});

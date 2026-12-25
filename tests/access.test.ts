import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
  }),
}));

import { GET as access } from "@/app/api/access/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { GET as comeBack } from "@/app/api/checkout/return/route";
import { POST as makePlan } from "@/app/api/plan/route";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { POST as restore } from "@/app/api/restore/route";
import { ACCESS_COOKIE, CHECKOUT_COOKIE, hashNonce, issueToken, restoreCodeFor } from "@/lib/server/access";
import { newRestoreCode, readRestoreCode, showRestoreCode } from "@/lib/server/restoreCode";
import { network } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";

const ID = "cs_test_abcdefghij1234567890";
const ANSWERS = {
  sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
  activityLevel: "light", dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01",
};
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const back = (id: string) => comeBack(new Request(`http://site.test/api/checkout/return?session_id=${id}`));
const paid = async () => ((await (await access()).json()) as { paid: boolean }).paid;

/** What Stripe would say about the purchase. */
let session: Record<string, unknown>;
let stripeStatus: number;
const usedKeys = new Set<string>();

beforeEach(() => {
  jar.clear();
  usedKeys.clear();
  vi.stubEnv("ACCESS_SECRET", "s".repeat(40));
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.stubEnv("SITE_URL", "https://real.example");
  vi.stubEnv("TEST_CHECKOUT", "");
  stripeStatus = 200;
  session = { mode: "payment", payment_status: "paid", metadata: { product: "autopilot30" }, payment_intent: { latest_charge: {} } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes("/payment_intents/search")) {
      const pi = session.payment_intent as { id?: string; metadata?: { restore?: string } };
      const code = /"restore"\]:"(\w+)"/.exec(new URL(url).searchParams.get("query")!)?.[1];
      return Response.json({ data: pi.metadata?.restore === code ? [{ id: pi.id }] : [] }, { status: stripeStatus });
    }
    if (url.includes("payment_intent=")) return Response.json({ data: [{ id: ID }] }, { status: stripeStatus });
    if (url.includes("/payment_intents/")) {
      const key = new Headers(init.headers).get("Idempotency-Key")!;
      const repeat = usedKeys.has(key);
      usedKeys.add(key);
      await new Promise((r) => setTimeout(r, 5));
      if (!repeat) {
        const pi = session.payment_intent as Record<string, unknown>;
        const [[field, value]] = [...(init.body as URLSearchParams)];
        const metadata = { ...(pi.metadata as object), [field.slice(9, -1)]: value };
        session = { ...session, payment_intent: { ...pi, metadata } };
      }
      return Response.json({}, { headers: repeat ? { "Idempotent-Replayed": "true" } : {} });
    }
    if (init.method !== "POST") return Response.json(session, { status: stripeStatus });
    const sent = init.body as URLSearchParams;
    session = { ...session, metadata: { product: sent.get("metadata[product]"), browser: sent.get("metadata[browser]") },
      payment_intent: { id: "pi_new", latest_charge: {}, metadata: { restore: sent.get("payment_intent_data[metadata][restore]") } } };
    return Response.json({ url: "https://checkout.stripe.com/c/x", id: ID });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("buying", () => {
  it("grants access only after a paid checkout in the same browser", async () => {
    expect(await paid()).toBe(false);
    expect((await makePlan(post("/api/plan", ANSWERS))).status).toBe(402);
    const res = await checkout(post("/api/checkout"));
    expect(((await res.json()) as { url: string }).url).toBe("https://checkout.stripe.com/c/x");
    expect((await back(ID)).headers.get("location")).toBe("/success");
    expect(await paid()).toBe(true);
    const plan = await (await makePlan(post("/api/plan", ANSWERS))).json();
    expect(plan.plan).toHaveLength(30);
    expect(plan.targets.calorieTarget).toBeGreaterThanOrEqual(1350);
  });

  it("charges the listed price and uses our own address, not the visitor's", async () => {
    await checkout(post("/api/checkout", {}, { host: "evil.test" }));
    const sent = vi.mocked(fetch).mock.calls[0][1]!.body as URLSearchParams;
    expect(sent.get("line_items[0][price_data][unit_amount]")).toBe("2400");
    expect(sent.get("success_url")).toMatch(/^https:\/\/real\.example\//);
  });

  it("refuses unpaid, refunded, disputed, foreign, and shared purchases", async () => {
    jar.set(CHECKOUT_COOKIE, "n".repeat(43));
    const mine = { product: "autopilot30", browser: hashNonce("n".repeat(43)) };
    const bad = [
      { ...session, metadata: mine, payment_status: "unpaid" },
      { ...session, metadata: mine, payment_intent: { latest_charge: { refunded: true } } },
      { ...session, metadata: mine, payment_intent: { latest_charge: { disputed: true } } },
      { ...session, metadata: { ...mine, product: "other" } },
      { ...session, metadata: { ...mine, browser: hashNonce("other") } },
      { ...session, metadata: { product: "autopilot30" } },
    ];
    for (const s of bad) {
      session = s;
      await back(ID);
      expect(jar.has(ACCESS_COOKIE)).toBe(false);
    }
    for (const id of ["test", "", "../customers", "cs_x?expand=1", `${ID}/expire`]) {
      await back(id);
      expect(jar.has(ACCESS_COOKIE)).toBe(false);
    }
  });

  it("reuses an open payment page, and sells again once every plan is used", async () => {
    const buy = async () => ((await (await checkout(post("/api/checkout"))).json()) as { url: string }).url;
    const sold = () => vi.mocked(fetch).mock.calls.filter(([u, i]) => i?.method === "POST" && String(u).endsWith("/sessions")).length;
    await buy();
    session = { ...session, payment_status: "unpaid", status: "open", url: "https://checkout.stripe.com/c/open" };
    expect(await buy()).toBe("https://checkout.stripe.com/c/open");
    expect(sold()).toBe(1);

    session = { ...session, payment_status: "paid", status: "complete", url: null };
    expect(await buy()).toBe("/success");
    expect(sold()).toBe(1);
    const pi = session.payment_intent as object;
    session = { ...session, payment_intent: { ...pi, metadata: { plans: "30" } } };
    expect(await buy()).toBe("https://checkout.stripe.com/c/x");
    expect(sold()).toBe(2);
  });

  it("does not open without a signing secret or Stripe, and never charges a buyer twice", async () => {
    vi.stubEnv("ACCESS_SECRET", "short");
    expect((await checkout(post("/api/checkout"))).status).toBe(503);
    vi.stubEnv("ACCESS_SECRET", "s".repeat(40));
    jar.set(ACCESS_COOKIE, issueToken(ID)!);
    expect(await (await checkout(post("/api/checkout"))).json()).toEqual({ url: "/success" });
    jar.clear();
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect((await checkout(post("/api/checkout"))).status).toBe(503);
  });

  it("allows test purchases only when switched on, off Vercel, without Stripe", async () => {
    vi.stubEnv("TEST_CHECKOUT", "true");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    await checkout(post("/api/checkout"));
    await back("test");
    expect(await paid()).toBe(true);
    vi.stubEnv("VERCEL", "1");
    expect(await paid()).toBe(false);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await paid()).toBe(false);
  });
});

describe("the access cookie", () => {
  it("rejects anything forged or altered", async () => {
    const good = issueToken(ID)!;
    const [body, mac] = good.split(".");
    const forged = Buffer.from(JSON.stringify({ purchase: ID, checkedAt: 9e9 })).toString("base64url");
    for (const c of ["", "paid", body, `${body}.`, `${forged}.${mac}`, `${good}.x`, `${body}.${mac.slice(0, -4)}`, "a".repeat(5000)]) {
      jar.set(ACCESS_COOKIE, c);
      expect(await paid()).toBe(false);
    }
    jar.set(ACCESS_COOKIE, good);
    expect(await paid()).toBe(true);
    vi.stubEnv("ACCESS_SECRET", "t".repeat(40));
    expect(await paid()).toBe(false);
  });

  it("is checked with Stripe hourly, so a refund ends access", async () => {
    const old = issueToken(ID, Math.floor(Date.now() / 1000) - 2 * 86_400)!;
    jar.set(ACCESS_COOKIE, old);
    expect(await paid()).toBe(true);
    expect(jar.get(ACCESS_COOKIE)).not.toBe(old);
    jar.set(ACCESS_COOKIE, old);
    session = { ...session, payment_intent: { latest_charge: { refunded: true } } };
    expect(await paid()).toBe(false);
    expect((await makePlan(post("/api/plan", ANSWERS))).status).toBe(402);
  });

  it("survives a short Stripe outage but not a long one", async () => {
    stripeStatus = 500;
    const aged = (days: number) => issueToken(ID, Math.floor(Date.now() / 1000) - days * 86_400)!;
    jar.set(ACCESS_COOKIE, aged(3));
    expect(await paid()).toBe(true);
    jar.set(ACCESS_COOKIE, aged(8));
    expect(await paid()).toBe(false);
  });
});

describe("holes found by the attack test", () => {
  const plan = async () => (await makePlan(post("/api/plan", ANSWERS))).status;

  it("stops one purchase from making plans for a crowd", async () => {
    const id = `${ID}crowd`;
    jar.set(ACCESS_COOKIE, issueToken(id)!);
    session = { ...session, payment_intent: { id: "pi_1", metadata: { plans: "29" }, latest_charge: {} } };
    expect(await plan()).toBe(200);
    expect(await plan()).toBe(403);
  });

  it("counts plans correctly when requests arrive together", async () => {
    jar.set(ACCESS_COOKIE, issueToken(`${ID}race`)!);
    session = { ...session, payment_intent: { id: "pi_2", metadata: { plans: "24" }, latest_charge: {} } };
    const results = await Promise.all(Array.from({ length: 10 }, plan));
    expect(results.filter((r) => r === 200)).toHaveLength(6);
    expect(results.filter((r) => r === 403)).toHaveLength(4);
  });

  it("does not charge again when a buyer paid but never came back", async () => {
    session = { ...session, payment_status: "unpaid" };
    await checkout(post("/api/checkout"));
    const again = async () => (await (await checkout(post("/api/checkout"))).json()) as { url: string };
    expect((await again()).url).toContain("checkout.stripe.com");
    session = { ...session, payment_status: "paid" };
    expect(await again()).toEqual({ url: "/success" });
    expect(await paid()).toBe(true);
  });

  it("asks to retry, not pay again, while Stripe is down", async () => {
    await checkout(post("/api/checkout"));
    stripeStatus = 500;
    expect((await checkout(post("/api/checkout"))).status).toBe(502);
    expect((await back(ID)).headers.get("location")).toContain("checkout=retry");
    stripeStatus = 200;
    expect((await back(ID)).headers.get("location")).toBe("/success");
  });

  it("stops new plans the moment a purchase is refunded", async () => {
    jar.set(ACCESS_COOKIE, issueToken(`${ID}refund`)!);
    expect(await plan()).toBe(200);
    session = { ...session, payment_intent: { latest_charge: { refunded: true } } };
    expect(await plan()).toBe(402);
  });

  it("refuses test cards on the live site", async () => {
    jar.set(ACCESS_COOKIE, issueToken(ID)!);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await paid()).toBe(false);
    jar.clear();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await checkout(post("/api/checkout"))).status).toBe(503);
  });

  it("limits each visitor without letting one lock out the rest", async () => {
    session = { ...session, payment_status: "unpaid" };
    const from = async (ip: string) => (await checkout(post("/api/checkout", {}, { "x-real-ip": ip }))).status;
    for (let i = 0; i < 15; i++) expect(await from("9.9.9.9")).toBe(200); // header not trusted here
    vi.stubEnv("VERCEL", "1");
    for (let i = 0; i < 10; i++) expect(await from("1.1.1.1")).toBe(200);
    expect(await from("1.1.1.1")).toBe(429);
    expect(await from("2.2.2.2")).toBe(200);
    expect(network("2001:db8::1")).toBe(network("2001:0db8:0:0:ffff::9"));
    expect(network("2001:db8:1::1")).not.toBe(network("2001:db8:2::1"));
  });
});

describe("another device", () => {
  const tryCode = (code: unknown) => restore(post("/api/restore", { code }));
  const buy = async () => {
    await checkout(post("/api/checkout"));
    await back(ID);
    return (await restoreCodeFor(jar.get(ACCESS_COOKIE)))!;
  };

  it("opens the purchase with the code on the receipt", async () => {
    const code = await buy();
    const sent = vi.mocked(fetch).mock.calls[0][1]!.body as URLSearchParams;
    expect(sent.get("payment_intent_data[description]")).toContain(showRestoreCode(code));
    jar.clear();
    expect((await tryCode(showRestoreCode(code).toLowerCase())).status).toBe(200);
    expect(await paid()).toBe(true);
    expect((await makePlan(post("/api/plan", ANSWERS))).status).toBe(200);
  });

  it("refuses wrong, damaged, and hostile codes", async () => {
    await buy();
    jar.clear();
    expect((await tryCode("A".repeat(20))).status).toBe(404);
    for (const c of [null, 5, {}, "", "short", `${"A".repeat(19)}"`, `" OR metadata["product"]:"autopilot30`, "A".repeat(200)]) {
      expect((await tryCode(c)).status).toBe(400);
    }
    expect((await restore(post("/api/restore", null))).status).toBe(400);
    expect((await restore(post("/api/restore", {}, { origin: "https://evil.test" }))).status).toBe(403);
    expect(await paid()).toBe(false);
    expect(await restoreCodeFor(undefined)).toBeNull();
  });

  it("stops at ten devices, and at once after a refund", async () => {
    const code = await buy();
    for (let i = 0; i < 10; i++) {
      jar.clear();
      expect((await tryCode(code)).status).toBe(200);
    }
    jar.clear();
    expect((await tryCode(code)).status).toBe(403);
    const pi = session.payment_intent as object;
    session = { ...session, payment_intent: { ...pi, metadata: { restore: code }, latest_charge: { refunded: true } } };
    expect((await tryCode(code)).status).toBe(404);
  });

  it("switches to another purchase, and typing your own code again is free", async () => {
    const code = await buy();
    expect((await tryCode(code)).status).toBe(200);
    expect((session.payment_intent as { metadata: Record<string, string> }).metadata.restores).toBeUndefined();
    jar.set(ACCESS_COOKIE, issueToken("cs_test_anotherpurchase00")!);
    session = { ...session, payment_intent: { ...(session.payment_intent as object), metadata: { restore: "B".repeat(20) } } };
    expect((await tryCode("A".repeat(20))).status).toBe(404);
  });

  it("does not hand out restores that Stripe could not count", async () => {
    const real = vi.mocked(fetch).getMockImplementation()!;
    const code = await buy();
    jar.clear();
    vi.mocked(fetch).mockImplementation(async (url, init) =>
      String(url).includes("/payment_intents/pi_new") ? new Response("{}", { status: 429 }) : real(url, init));
    expect((await tryCode(code)).status).toBe(503);
    expect(await paid()).toBe(false);
  });

  it("says to try again while Stripe is down", async () => {
    const code = await buy();
    jar.clear();
    stripeStatus = 500;
    expect((await tryCode(code)).status).toBe(503);
  });

  it("reads look-alike letters and never needs them", () => {
    expect(readRestoreCode("oooo-iiii-llll-0000-1111")).toBe("00001111111100001111");
    for (let i = 0; i < 200; i++) {
      const code = newRestoreCode();
      expect(readRestoreCode(showRestoreCode(code))).toBe(code);
    }
  });
});

describe("requests", () => {
  it("turns away other websites", async () => {
    const outside: Record<string, string>[] = [{ origin: "https://evil.test" }, { origin: "null" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }];
    for (const h of outside) {
      expect((await checkout(post("/api/checkout", {}, h))).status).toBe(403);
      expect((await makePlan(post("/api/plan", ANSWERS, h))).status).toBe(403);
    }
  });

  it("rejects bad or oversized plan answers", async () => {
    jar.set(ACCESS_COOKIE, issueToken(ID)!);
    const bad = [null, [], "x", { ...ANSWERS, age: 17 }, { ...ANSWERS, age: "35" }, { ...ANSWERS, startWeightKg: 1e9 }, { ...ANSWERS, sex: "__proto__" }, { ...ANSWERS, startDate: "2027-02-31" }, { ...ANSWERS, mealsPerDay: 99 }];
    for (const b of bad) expect((await makePlan(post("/api/plan", b))).status).toBe(400);
    expect((await makePlan(post("/api/plan", { ...ANSWERS, pad: "x".repeat(5000) }))).status).toBe(413);
  });

  it("keeps buyers signed in while the secret is changed, only if the old one is kept", async () => {
    const old = process.env.ACCESS_SECRET!;
    jar.set(ACCESS_COOKIE, issueToken(ID)!);
    vi.stubEnv("ACCESS_SECRET", "n".repeat(40));
    expect(await paid()).toBe(false);
    vi.stubEnv("ACCESS_SECRET_PREVIOUS", old);
    expect(await paid()).toBe(true);
  });

  it("never plans weight loss below a healthy weight", async () => {
    jar.set(ACCESS_COOKIE, issueToken(`${ID}bmi`)!);
    const plan = async (change: object) => (await makePlan(post("/api/plan", { ...ANSWERS, ...change }))).status;
    expect(await plan({ goalWeightKg: 45 })).toBe(422);
    expect(await plan({ startWeightKg: 48, goalWeightKg: 60 })).toBe(422);
    expect(await plan({ goalWeightKg: 51 })).toBe(200);
  });

  it("accepts only events signed by Stripe", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
    const body = JSON.stringify({});
    const t = Math.floor(Date.now() / 1000);
    const sig = (at: number, key = "whsec_x") => `t=${at},v1=${createHmac("sha256", key).update(`${at}.${body}`).digest("hex")}`;
    expect((await webhook(post("/w", {}, { "stripe-signature": sig(t) }))).status).toBe(200);
    for (const h of ["", "t=1", sig(t, "wrong"), sig(t - 900), `t=${t},v1=`, `t=NaN,v1=00`]) {
      expect((await webhook(post("/w", {}, { "stripe-signature": h }))).status).toBe(400);
      expect(validSignature(body, h, "whsec_x")).toBe(false);
    }
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await webhook(post("/w", {}, { "stripe-signature": sig(t) }))).status).toBe(503);
  });
});

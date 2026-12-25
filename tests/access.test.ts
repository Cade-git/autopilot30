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
import { POST as portal } from "@/app/api/portal/route";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { POST as restore } from "@/app/api/restore/route";
import { ACCESS_COOKIE, CHECKOUT_COOKIE, hashNonce, issueToken, restoreCodeFor } from "@/lib/server/access";
import { newRestoreCode, readRestoreCode, showRestoreCode } from "@/lib/server/restoreCode";
import { network } from "@/lib/server/request";
import { readBillingEvent } from "@/lib/server/billing";
import { validSignature } from "@/lib/server/stripe";
import { FakeStripe, nowSeconds } from "./fakeStripe";

const ANSWERS = {
  sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
  activityLevel: "light", dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01",
};
const DAY = 86_400;
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const back = async (id: string) => (await comeBack(new Request(`http://site.test/api/checkout/return?session_id=${id}`))).headers.get("location");
const paid = async () => ((await (await access()).json()) as { paid: boolean }).paid;
const plan = async (change: object = {}) => (await makePlan(post("/api/plan", { ...ANSWERS, ...change }))).status;
const urlOf = async (res: Response) => ((await res.json()) as { url: string }).url;
const buy = async (body: unknown = {}) => urlOf(await checkout(post("/api/checkout", body)));

let stripe: FakeStripe;
/** Signs this browser in to a subscription. */
const hold = (sub: { id: string }, secondsAgo = 0) => jar.set(ACCESS_COOKIE, issueToken(`test:${sub.id}`, nowSeconds() - secondsAgo)!);
/** The whole purchase, as a buyer does it. */
const subscribe = async (body: unknown = {}) => {
  await buy(body);
  const { id } = stripe.lastSession();
  const sub = stripe.pay(id);
  expect(await back(id)).toBe("/success");
  return sub;
};

beforeEach(() => {
  jar.clear();
  stripe = new FakeStripe();
  vi.stubGlobal("fetch", vi.fn(stripe.fetch));
  vi.stubEnv("ACCESS_SECRET", "s".repeat(40));
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.stubEnv("STRIPE_PRICE_YEARLY", "price_year");
  vi.stubEnv("STRIPE_PRICE_MONTHLY", "price_month");
  vi.stubEnv("SITE_URL", "https://real.example");
  vi.stubEnv("TEST_CHECKOUT", "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("subscribing", () => {
  it("gives access only after a paid checkout in the same browser", async () => {
    expect(await paid()).toBe(false);
    expect(await plan()).toBe(402);
    expect(await buy()).toContain("https://checkout.stripe.com/");
    const { id } = stripe.lastSession();
    expect(await back(id)).toContain("checkout=unpaid");
    stripe.pay(id);
    expect(await back(id)).toBe("/success");
    expect(await paid()).toBe(true);
    expect(await plan()).toBe(200);
  });

  it("sells yearly by default, monthly on request, and nothing else", async () => {
    const price = () => stripe.sent.filter((s) => s.path === "checkout/sessions").at(-1)!.form!;
    const bare = new Request("http://site.test/api/checkout", { method: "POST", headers: { host: "site.test" } });
    await checkout(bare);
    expect(price().get("line_items[0][price]")).toBe("price_year");
    expect(price().get("mode")).toBe("subscription");
    jar.clear();
    await checkout(post("/api/checkout", { interval: "monthly" }, { host: "site.test" }));
    expect(price().get("line_items[0][price]")).toBe("price_month");
    expect(price().get("custom_text[submit][message]")).toContain("every month until you cancel");
    expect(price().get("success_url")).toMatch(/^https:\/\/real\.example\//);
    for (const bad of [{ interval: "weekly" }, { interval: 1 }, { interval: null }, { plan: "monthly" }, [1], "monthly"]) expect((await checkout(post("/api/checkout", bad))).status).toBe(400);
  });

  it("stays closed when a setting is missing", async () => {
    for (const [name, value] of [["ACCESS_SECRET", "short"], ["STRIPE_SECRET_KEY", ""], ["STRIPE_PRICE_YEARLY", ""], ["SITE_URL", ""]]) {
      const before = process.env[name];
      vi.stubEnv(name, value);
      expect((await checkout(post("/api/checkout"))).status).toBe(503);
      vi.stubEnv(name, before);
    }
    expect(stripe.sent).toHaveLength(0);
  });

  it("refuses unpaid, ended, foreign, and shared purchases", async () => {
    await buy();
    const { id } = stripe.lastSession();
    const sub = stripe.pay(id);
    const session = stripe.sessions.get(id)!;
    const good = { ...session };
    const refused = async () => { expect(await back(id)).toContain("checkout=unpaid"); expect(jar.has(ACCESS_COOKIE)).toBe(false); };
    for (const bad of [{ payment_status: "unpaid" }, { mode: "payment" }, { metadata: { ...good.metadata, product: "other" } }, { metadata: { ...good.metadata, browser: hashNonce("other") } }]) {
      Object.assign(session, good, bad);
      await refused();
    }
    Object.assign(session, good);
    for (const status of ["canceled", "incomplete", "incomplete_expired", "unpaid", "paused"]) {
      sub.status = status;
      await refused();
    }
    sub.status = "active";
    for (const odd of ["test", "", "../customers", "cs_x?expand=1", `${id}/expire`]) {
      await back(odd);
      expect(jar.has(ACCESS_COOKIE)).toBe(false);
    }
  });

  it("never sells a second subscription to someone who has one", async () => {
    const sub = await subscribe();
    expect(await buy()).toBe("/success");
    expect(await buy({ interval: "monthly" })).toBe("/success");
    sub.metadata.plans = `${new Date().toISOString().slice(0, 7)}:30`;
    expect(await buy()).toBe("/success"); // out of plans is not a reason to charge again
    sub.status = "unpaid";
    expect(await buy()).toBe("https://billing.stripe.com/p/home"); // fix the card instead
    expect(stripe.count("checkout/sessions")).toBe(1);
    sub.status = "canceled";
    expect(await buy()).toContain("checkout.stripe.com");
    expect(stripe.count("checkout/sessions")).toBe(2);
  });

  it("keeps one payment page open per browser, and swaps it when the plan changes", async () => {
    const yearly = await buy();
    const first = stripe.lastSession().id;
    expect(await buy()).toBe(yearly);
    expect(stripe.count("checkout/sessions")).toBe(1);
    const monthly = await buy({ interval: "monthly" });
    expect(monthly).not.toBe(yearly);
    expect(() => stripe.pay(first)).toThrow();
  });

  it("makes one payment page when requests overlap", async () => {
    await access(); // the page load that hands out the browser's code
    const [a, b] = await Promise.all([buy(), buy()]);
    expect(a).toBe(b);
    expect(stripe.sessions.size).toBe(1);
    jar.clear();
    await access();
    const both = await Promise.all(["yearly", "monthly"].map((p) => checkout(post("/api/checkout", { interval: p }))));
    expect(both.map((r) => r.status).sort()).toEqual([200, 502]);
    expect(stripe.sessions.size).toBe(2);
    stripe.pay(stripe.lastSession().id);
    expect(await back(stripe.lastSession().id)).toBe("/success");
  });

  it("moves to the new subscription when an old cookie still looks fresh", async () => {
    const old = await subscribe();
    old.status = "canceled";
    const sub = await subscribe({ interval: "monthly" });
    expect(await plan()).toBe(200);
    await portal(post("/api/portal"));
    expect(stripe.sent.at(-1)!.form!.get("customer")).toBe(sub.customer);
    expect(await back("cs_test_unknown12345")).toBe("/success"); // an odd link does not take access away
  });

  it("does not open a second page when the payment lands mid-request", async () => {
    await buy();
    const { id } = stripe.lastSession();
    const real = stripe.fetch;
    let reads = 0;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const res = await real(String(url), init);
      if (String(url).includes(id) && ++reads === 1) stripe.pay(id);
      return res;
    });
    await buy();
    expect(stripe.sessions.size).toBe(1);
    expect(await buy()).toBe("/success");
  });

  it("does not charge again when a buyer paid but never came back", async () => {
    await buy();
    stripe.pay(stripe.lastSession().id);
    expect(await buy({ interval: "monthly" })).toBe("/success");
    expect(await paid()).toBe(true);
    expect(stripe.subs.size).toBe(1);
  });

  it("asks to retry, not pay again, while Stripe is down", async () => {
    await buy();
    const { id } = stripe.lastSession();
    stripe.pay(id);
    stripe.down = true;
    expect((await checkout(post("/api/checkout"))).status).toBe(502);
    expect(await back(id)).toContain("checkout=retry");
    stripe.down = false;
    expect(await back(id)).toBe("/success");
  });

  it("allows test purchases only when switched on, off Vercel, without Stripe", async () => {
    vi.stubEnv("TEST_CHECKOUT", "true");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    await buy();
    await back("test");
    expect(await paid()).toBe(true);
    expect((await portal(post("/api/portal"))).status).toBe(404);
    vi.stubEnv("VERCEL", "1");
    expect(await paid()).toBe(false);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await paid()).toBe(false);
  });

  it("refuses test cards on the live site", async () => {
    hold(stripe.addSub());
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await paid()).toBe(false);
    expect((await portal(post("/api/portal"))).status).toBe(404);
    jar.clear();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await checkout(post("/api/checkout"))).status).toBe(503);
  });
});

describe("while subscribed", () => {
  it("rejects a forged or altered cookie", async () => {
    const id = `test:${stripe.addSub().id}`;
    const good = issueToken(id)!;
    const [body, mac] = good.split(".");
    const forged = Buffer.from(JSON.stringify({ purchase: id, checkedAt: 9e9 })).toString("base64url");
    for (const c of ["", "paid", body, `${body}.`, `${forged}.${mac}`, `${good}.x`, `${body}.${mac.slice(0, -4)}`, "a".repeat(5000)]) {
      jar.set(ACCESS_COOKIE, c);
      expect(await paid()).toBe(false);
      expect((await portal(post("/api/portal"))).status).toBe(404);
    }
    jar.set(ACCESS_COOKIE, good);
    expect(await paid()).toBe(true);
  });

  it("ends access within minutes of the subscription ending, and new plans at once", async () => {
    const sub = stripe.addSub();
    hold(sub, 600);
    const old = jar.get(ACCESS_COOKIE);
    expect(await paid()).toBe(true);
    expect(jar.get(ACCESS_COOKIE)).not.toBe(old);
    sub.status = "canceled";
    expect(await plan()).toBe(402);
    hold(sub, 600);
    expect(await paid()).toBe(false);
  });

  it("keeps access until the end of a period that was already paid", async () => {
    hold(stripe.addSub({ cancel_at_period_end: true }), 600);
    expect(await paid()).toBe(true);
  });

  it("gives a failed renewal seven days", async () => {
    const failed = (days: number) => stripe.addSub({ status: "past_due", items: { data: [{ current_period_start: nowSeconds() - days * DAY }] } });
    hold(failed(6), 600);
    expect(await paid()).toBe(true);
    hold(failed(8), 600);
    expect(await paid()).toBe(false);
    expect(await urlOf(await portal(post("/api/portal")))).toContain("billing.stripe.com"); // still able to fix the card
  });

  it("survives a short Stripe outage but not a long one", async () => {
    const sub = stripe.addSub();
    stripe.down = true;
    hold(sub, 3 * DAY);
    expect(await paid()).toBe(true);
    expect(await buy()).toBe("/success");
    hold(sub, 8 * DAY);
    expect(await paid()).toBe(false);
  });

  it("makes 30 plans a month, counted right when requests arrive together", async () => {
    const month = new Date().toISOString().slice(0, 7);
    hold(stripe.addSub({ metadata: { plans: `${month}:24` } }));
    const results = await Promise.all(Array.from({ length: 10 }, () => plan()));
    expect(results.filter((r) => r === 200)).toHaveLength(6);
    expect(results.filter((r) => r === 403)).toHaveLength(4);
    hold(stripe.addSub({ metadata: { plans: "2020-01:30" } }));
    expect(await plan()).toBe(200);
  });

  it("limits each visitor without letting one lock out the rest", async () => {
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

describe("cancelling", () => {
  it("opens Stripe's portal for the subscription in the cookie only", async () => {
    const sub = await subscribe();
    expect(await urlOf(await portal(post("/api/portal")))).toBe("https://billing.stripe.com/p/home");
    expect(await urlOf(await portal(post("/api/portal", { cancel: true, customer: "cus_other" })))).toBe("https://billing.stripe.com/p/cancel");
    const { form } = stripe.sent.at(-1)!;
    expect(form!.get("customer")).toBe(sub.customer);
    expect(form!.get("flow_data[subscription_cancel][subscription]")).toBe(sub.id);
    expect(form!.get("return_url")).toBe("https://real.example/progress");
  });

  it("falls back to the whole portal when there is nothing left to cancel", async () => {
    hold(stripe.addSub());
    stripe.noPortalFlow = true;
    expect(await urlOf(await portal(post("/api/portal", { cancel: true })))).toBe("https://billing.stripe.com/p/home");
  });

  it("refuses strangers and other websites", async () => {
    expect((await portal(post("/api/portal"))).status).toBe(404);
    hold(stripe.addSub());
    expect((await portal(post("/api/portal", {}, { origin: "https://evil.test" }))).status).toBe(403);
    stripe.down = true;
    expect((await portal(post("/api/portal"))).status).toBe(503);
  });
});

describe("another device", () => {
  const tryCode = async (code: unknown) => (await restore(post("/api/restore", { code }))).status;
  const buyCode = async () => { await subscribe(); return (await restoreCodeFor(jar.get(ACCESS_COOKIE)))!; };

  it("opens the subscription with the code printed on the invoice", async () => {
    const code = await buyCode();
    expect(stripe.sent.find((s) => s.path === "customers")!.form!.get("invoice_settings[footer]")).toContain(showRestoreCode(code));
    jar.clear();
    expect(await tryCode(showRestoreCode(code).toLowerCase())).toBe(200);
    expect(await paid()).toBe(true);
    expect(await plan()).toBe(200);
  });

  it("refuses wrong, damaged, and hostile codes", async () => {
    await buyCode();
    jar.clear();
    expect(await tryCode("A".repeat(20))).toBe(404);
    for (const c of [null, 5, {}, "", "short", `${"A".repeat(19)}"`, `" OR metadata["product"]:"autopilot30`, "A".repeat(200)]) expect(await tryCode(c)).toBe(400);
    expect((await restore(post("/api/restore", null))).status).toBe(400);
    expect((await restore(post("/api/restore", {}, { origin: "https://evil.test" }))).status).toBe(403);
    expect(await paid()).toBe(false);
    expect(await restoreCodeFor(undefined)).toBeNull();
  });

  it("stops at ten devices a year, and when the subscription ends", async () => {
    const code = await buyCode();
    const sub = [...stripe.subs.values()][0];
    expect(await tryCode(code)).toBe(200); // your own code again is free
    expect(sub.metadata.restores).toBeUndefined();
    for (let i = 0; i < 10; i++) { jar.clear(); expect(await tryCode(code)).toBe(200); }
    jar.clear();
    expect(await tryCode(code)).toBe(403);
    sub.metadata.restores = "2020:10"; // last counted in an earlier year
    stripe.used.clear();
    expect(await tryCode(code)).toBe(200);
    jar.clear();
    sub.status = "canceled";
    expect(await tryCode(code)).toBe(404);
  });

  it("does not hand out restores that Stripe could not count, or while it is down", async () => {
    const code = await buyCode();
    jar.clear();
    stripe.loseReply = true;
    expect(await tryCode(code)).toBe(200); // counted once although the answer got lost
    expect([...stripe.subs.values()][0].metadata.restores).toMatch(/:1$/);
    jar.clear();
    stripe.locked = true;
    expect(await tryCode(code)).toBe(503);
    stripe.down = true;
    expect(await tryCode(code)).toBe(503);
    expect(await paid()).toBe(false);
  });

  it("reads look-alike letters and never needs them", () => {
    expect(readRestoreCode("oooo-iiii-llll-0000-1111")).toBe("00001111111100001111");
    for (let i = 0; i < 200; i++) {
      const code = newRestoreCode(`try ${i}`, "secret");
      expect(readRestoreCode(showRestoreCode(code))).toBe(code);
    }
  });
});

describe("webhooks", () => {
  const event = (type: string, object: object) => ({ type, data: { object } });

  it("understands the four billing events", () => {
    const read = (type: string, object: object) => readBillingEvent(event(type, object));
    expect(read("checkout.session.completed", { mode: "subscription", subscription: "sub_1" })).toEqual({ kind: "started", subscription: "sub_1" });
    expect(read("customer.subscription.updated", { id: "sub_1", status: "active", cancel_at_period_end: true })).toEqual({ kind: "changed", subscription: "sub_1", status: "active", ending: true });
    expect(read("customer.subscription.deleted", { id: "sub_1" })).toEqual({ kind: "ended", subscription: "sub_1" });
    const failed = { kind: "payment_failed", subscription: "sub_1", attempt: 2 };
    expect(read("invoice.payment_failed", { attempt_count: 2, parent: { subscription_details: { subscription: "sub_1" } } })).toEqual(failed);
    expect(read("invoice.payment_failed", { attempt_count: 2, subscription: "sub_1" })).toEqual(failed);
    for (const e of [null, 1, {}, event("charge.refunded", {}), event("invoice.payment_failed", {}), event("checkout.session.completed", { mode: "payment" })]) expect(readBillingEvent(e)).toBeNull();
  });

  it("accepts only events signed by Stripe", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const payload = event("customer.subscription.deleted", { id: "sub_1" });
    const body = JSON.stringify(payload);
    const t = nowSeconds();
    const sig = (at: number, key = "whsec_x") => `t=${at},v1=${createHmac("sha256", key).update(`${at}.${body}`).digest("hex")}`;
    for (const h of ["", "t=1", sig(t, "wrong"), sig(t - 900), `t=${t},v1=`, `t=NaN,v1=00`]) {
      expect((await webhook(post("/w", payload, { "stripe-signature": h }))).status).toBe(400);
      expect(validSignature(body, h, "whsec_x")).toBe(false);
    }
    expect(log).not.toHaveBeenCalled();
    expect((await webhook(post("/w", payload, { "stripe-signature": sig(t) }))).status).toBe(200);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await webhook(post("/w", payload, { "stripe-signature": sig(t) }))).status).toBe(503);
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
    hold(stripe.addSub());
    const bad = [null, [], "x", { ...ANSWERS, age: 17 }, { ...ANSWERS, age: "35" }, { ...ANSWERS, startWeightKg: 1e9 }, { ...ANSWERS, sex: "__proto__" }, { ...ANSWERS, startDate: "2027-02-31" }, { ...ANSWERS, mealsPerDay: 99 }];
    for (const b of bad) expect((await makePlan(post("/api/plan", b))).status).toBe(400);
    expect((await makePlan(post("/api/plan", { ...ANSWERS, pad: "x".repeat(5000) }))).status).toBe(413);
  });

  it("keeps buyers signed in while the secret is changed, only if the old one is kept", async () => {
    const old = process.env.ACCESS_SECRET!;
    hold(stripe.addSub());
    vi.stubEnv("ACCESS_SECRET", "n".repeat(40));
    expect(await paid()).toBe(false);
    vi.stubEnv("ACCESS_SECRET_PREVIOUS", old);
    expect(await paid()).toBe(true);
  });

  it("never plans weight loss below a healthy weight", async () => {
    hold(stripe.addSub());
    expect(await plan({ goalWeightKg: 45 })).toBe(422);
    expect(await plan({ startWeightKg: 48, goalWeightKg: 60 })).toBe(422);
    expect(await plan({ goalWeightKg: 51 })).toBe(200);
  });
});

import { createHmac } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { GET as access } from "@/app/api/access/route";
import { POST as removeAccount } from "@/app/api/account/delete/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { POST as forgot } from "@/app/api/auth/forgot/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as reset } from "@/app/api/auth/reset/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as signout } from "@/app/api/auth/signout/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { GET as comeBack } from "@/app/api/checkout/return/route";
import { POST as makePlan } from "@/app/api/plan/route";
import { POST as portal } from "@/app/api/portal/route";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { POST as sync } from "@/app/api/sync/route";
import { SESSION_COOKIE, issueSession, readSession } from "@/lib/server/account";
import { billingCustomer } from "@/lib/server/billing";
import { network } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";
import { emptyState } from "@/lib/state";
import { changesSince, fromEntries, markSent, merge, mergeTab, toEntries } from "@/lib/sync";
import type { Entries } from "@/lib/sync";
import type { AppState, UserProfile } from "@/lib/types";
import { FakeStripe, nowSeconds } from "./fakeStripe";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const ANSWERS = {
  sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
  activityLevel: "light", dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01",
};
const DAY = 86_400;
const PASSWORD = "long enough";
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = (path: string) => new Request(`http://site.test${path}`);
const json = async <T,>(res: Response) => (await res.json()) as T;
const who = async () => json<{ paid: boolean; user: string | null }>(await access(get("/api/access")));
const paid = async () => (await who()).paid;
const plan = async (change: object = {}) => (await makePlan(post("/api/plan", { ...ANSWERS, ...change }))).status;
const urlOf = async (res: Response) => (await json<{ url: string }>(res)).url;
const buy = async (body: unknown = {}) => urlOf(await checkout(post("/api/checkout", body)));
const back = async () => (await comeBack(get("/api/checkout/return"))).headers.get("location");
const join = async (email = "a@example.com", password: unknown = PASSWORD) => (await signup(post("/api/auth/signup", { email, password }))).status;
const enter = async (email = "a@example.com", password: unknown = PASSWORD) => (await signin(post("/api/auth/signin", { email, password }))).status;
const row = async (id: string) => (await supabase.pg.query<Record<string, unknown>>("select * from public.accounts where id = $1", [id])).rows[0];
const useDevice = (other: Map<string, string>) => { jar = other; };
/** Pretends the copy of the subscription was read a while ago. */
const age = (seconds: number) => supabase.pg.exec(`update public.accounts set billing_checked_at = now() - interval '${seconds} seconds'`);

let stripe: FakeStripe;
let supabase: FakeSupabase;
const subscribe = async (body: unknown = {}) => {
  await buy(body);
  const sub = stripe.pay();
  expect(await back()).toBe("/success");
  return sub;
};
const event = (type: string, customer: unknown) => ({ type, livemode: false, data: { object: { customer } } });
const hook = async (e: unknown, secret = "whsec_x") => {
  const body = JSON.stringify(e);
  const t = nowSeconds();
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return (await webhook(new Request("http://site.test/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${v1}` } }))).status;
};

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar = new Map();
  await supabase.clear();
  stripe = new FakeStripe();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (url.startsWith(SUPABASE) ? supabase : stripe).fetch(url, init)));
  for (const [k, v] of Object.entries({
    ACCESS_SECRET: "s".repeat(40), SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", STRIPE_SECRET_KEY: "sk_test_x",
    STRIPE_PRICE_YEARLY: "price_year", STRIPE_PRICE_MONTHLY: "price_month", STRIPE_WEBHOOK_SECRET: "whsec_x",
    SITE_URL: "https://real.example", TEST_CHECKOUT: "",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("accounts", () => {
  it("signs up and right in, without confirming an email", async () => {
    expect((await who()).user).toBeNull();
    expect(await join(" A@Example.com ")).toBe(200);
    const { user, paid } = await who();
    expect(paid).toBe(false);
    expect((await row(user!)).email).toBe("a@example.com");
    expect(supabase.sent[0].body.email_confirm).toBe(true);
    await signout(post("/api/auth/signout"));
    expect((await who()).user).toBeNull();
    expect(await enter("a@example.com")).toBe(200);
    expect((await who()).user).toBe(user);
  });

  it("refuses taken addresses, weak passwords and wrong passwords", async () => {
    await join();
    jar.clear();
    expect(await join()).toBe(409);
    for (const bad of ["", "nope", "a@b", "a b@example.com", 5, null]) expect(await join(bad as string)).toBe(400);
    for (const bad of ["short", "x".repeat(73), 5, null]) expect(await join("b@example.com", bad)).toBe(400);
    for (const bad of ["wrong password", "", null, "x".repeat(200)]) expect(await enter("a@example.com", bad)).toBe(401);
    expect(await enter("nobody@example.com")).toBe(401);
    expect(jar.size).toBe(0);
  });

  it("slows down password guessing, on one address and from one visitor", async () => {
    await join();
    expect(await enter("a@example.com", "guess")).toBe(401);
    await supabase.pg.exec("update public.attempts set count = 300");
    expect(await enter()).toBe(429);
    await supabase.pg.exec("update public.attempts set resets_at = now() - interval '1 second'");
    expect(await enter()).toBe(200);
    vi.stubEnv("CLIENT_IP_HEADER", "x-ip");
    const from = async (ip: string, n: number) => (await signin(post("/api/auth/signin", { email: `u${n}@example.com`, password: "x" }, { "x-ip": ip }))).status;
    for (let i = 0; i < 20; i++) expect(await from("1.1.1.1", i)).toBe(401);
    expect(await from("1.1.1.1", 99)).toBe(429);
    expect(await from("2.2.2.2", 99)).toBe(401);
    expect(supabase.sent.filter((s) => s.path.endsWith("/token")).at(-1)!.headers.get("sb-forwarded-for")).toBe("2.2.2.2");
  });

  it("ignores forged, foreign and old cookies", async () => {
    await join();
    const id = (await who()).user!;
    const good = jar.get(SESSION_COOKIE)!;
    const [body, mac] = good.split(".");
    const other = Buffer.from(JSON.stringify({ id: "someone-else", no: 0, at: Date.now() })).toString("base64url");
    for (const bad of [`${other}.${mac}`, body, `${body}.`, `${good}.x`, "x", `${body}.${"A".repeat(43)}`]) expect(readSession(bad)).toBeNull();
    vi.stubEnv("ACCESS_SECRET", "n".repeat(40));
    expect(readSession(good)).toBeNull();
    vi.stubEnv("ACCESS_SECRET_PREVIOUS", "s".repeat(40)); // changing the secret keeps people signed in
    expect(readSession(good)?.id).toBe(id);
  });

  it("refuses requests from other websites", async () => {
    await join();
    const evil = { origin: "https://evil.test" };
    for (const route of [signup, signin, forgot, reset, signout, checkout, portal, sync, removeAccount, makePlan]) {
      expect((await route(post("/api/x", { confirm: "DELETE" }, evil))).status).toBe(403);
    }
    expect((await who()).user).not.toBeNull();
  });

  it("does not sign anyone out while the database is down", async () => {
    await join();
    supabase.down = true;
    expect((await access(get("/api/access"))).status).toBe(503);
    expect(await plan()).toBe(503);
    expect(await enter()).toBe(502);
    supabase.down = false;
    expect((await who()).user).not.toBeNull();
  });
});

describe("Google", () => {
  const start = async (next = "") => (await google(get(`/api/auth/google?next=${next}`))).headers.get("location")!;
  const finish = async (code: string) => (await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location");

  it("signs in, and carries on to the chosen plan", async () => {
    const url = new URL(await start("monthly"));
    expect(url.origin).toBe(SUPABASE);
    expect(url.searchParams.get("redirect_to")).toBe("https://real.example/api/auth/callback");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(await finish(await supabase.google("g@example.com"))).toBe("/login?next=monthly");
    expect((await who()).user).not.toBeNull();
    await start("//evil.test");
    expect(await finish(await supabase.google("g@example.com"))).toBe("/login");
  });

  it("only works in the browser that started it", async () => {
    const code = await supabase.google("g@example.com");
    expect(await finish(code)).toBe("/login?problem=google");
    expect((await who()).user).toBeNull();
  });

  it("locks out whoever signed up with the address before its owner", async () => {
    await join("victim@example.com", "attacker's password");
    const attacker = jar;
    useDevice(new Map());
    await start();
    await finish(await supabase.google("victim@example.com"));
    const { user } = await who();
    expect(user).not.toBeNull();
    const victim = jar;
    useDevice(attacker);
    expect((await who()).user).toBeNull();
    expect(await enter("victim@example.com", "attacker's password")).toBe(401);
    // The owner stays signed in when they come back on a second device.
    useDevice(new Map());
    await start();
    await finish(await supabase.google("victim@example.com"));
    useDevice(victim);
    expect((await who()).user).toBe(user);
  });

  describe("beats an intruder who is quick", () => {
    /** Runs `attack` on the intruder's device and lets the owner sign in with Google in the middle of it. */
    const interrupt = async (when: string, attack: () => Promise<unknown>) => {
      const intruder = jar;
      let done = false;
      supabase.before = async (_, path) => {
        if (done || !path.endsWith(when)) return;
        done = true;
        useDevice(new Map());
        await start();
        expect(await finish(await supabase.google("victim@example.com"))).toBe("/login");
        useDevice(intruder);
      };
      await attack();
      expect(done).toBe(true);
      expect((await who()).user).toBeNull();
    };

    it("with a sign-in whose password was checked just before it was retired", async () => {
      await join("victim@example.com");
      jar.clear();
      await interrupt("/open_account", () => enter("victim@example.com"));
    });
    it("with a sign-up that is not finished", async () => {
      await interrupt("/open_account", () => join("victim@example.com"));
    });
    it("with an old session that is being renewed", async () => {
      await join("victim@example.com");
      const { user } = await who();
      jar.set(SESSION_COOKIE, issueSession(user!, 0, Date.now() - 40 * DAY * 1000));
      const renewing = access(get("/api/access"));
      await renewing;
      const intruder = jar;
      useDevice(new Map());
      await start();
      await finish(await supabase.google("victim@example.com"));
      useDevice(intruder);
      expect((await who()).user).toBeNull();
    });
  });
});

describe("a forgotten password", () => {
  it("is replaced once with the emailed link, and signs out other devices", async () => {
    await join();
    const { user } = await who();
    const old = jar;
    useDevice(new Map());
    expect((await forgot(post("/x", { email: "a@example.com" }))).status).toBe(200);
    const send = async (token: unknown, password: unknown) => (await reset(post("/x", { token, password }))).status;
    const token = `token-${user}`;
    expect(await send(token, "short")).toBe(400); // does not use the link up
    expect(await send(token, "a new password")).toBe(200);
    expect((await who()).user).toBe(user);
    expect(await send(token, "another password")).toBe(400);
    useDevice(old);
    expect((await who()).user).toBeNull();
    expect(await enter()).toBe(401);
    expect(await enter("a@example.com", "a new password")).toBe(200);
  });

  it("leaves nobody signed in when it fails half way", async () => {
    await join();
    const { user } = await who();
    const intruder = jar;
    useDevice(new Map());
    await forgot(post("/x", { email: "a@example.com" }));
    let ends = 0;
    supabase.before = (_, path) => { if (path.endsWith("/end_sessions") && ++ends === 2) throw new TypeError("connection lost"); };
    expect((await reset(post("/x", { token: `token-${user}`, password: "a new password" }))).status).toBe(502);
    supabase.before = null;
    expect(await enter("a@example.com", "a new password")).toBe(200);
    useDevice(intruder);
    expect((await who()).user).toBeNull();
  });

  it("does not say who has an account", async () => {
    await join();
    const ask = async (email: string) => { const r = await forgot(post("/x", { email })); return [r.status, await r.text()]; };
    expect(await ask("a@example.com")).toEqual(await ask("nobody@example.com"));
  });
});

describe("subscribing", () => {
  it("asks for an account first, then takes the chosen plan to the payment page", async () => {
    expect(await buy({ interval: "monthly" })).toBe("/login?next=monthly");
    expect(await buy()).toBe("/login?next=yearly");
    expect(stripe.sent).toHaveLength(0);
    await join();
    expect(await buy({ interval: "monthly" })).toContain("https://checkout.stripe.com/");
    const form = stripe.sent.find((s) => s.path === "checkout/sessions")!.form!;
    expect(form.get("line_items[0][price]")).toBe("price_month");
    expect(form.get("mode")).toBe("subscription");
    expect(form.get("custom_text[submit][message]")).toContain("every month until you cancel");
  });

  it("gives access only once Stripe says it is paid", async () => {
    await join();
    expect(await plan()).toBe(402);
    await buy();
    expect(await back()).toContain("checkout=unpaid");
    stripe.pay();
    expect(await back()).toBe("/success");
    expect(await paid()).toBe(true);
    expect(await plan()).toBe(200);
    const saved = await row((await who()).user!);
    expect(saved).toMatchObject({ subscription_status: "active", billing_plan: "yearly" });
    expect(String(saved.subscription)).toMatch(/^test:sub_/);
  });

  it("sells nothing unclear, and nothing while a setting is missing", async () => {
    await join();
    for (const bad of [{ interval: "weekly" }, { interval: 1 }, { interval: null }, { plan: "monthly" }, [1], "monthly"]) {
      expect((await checkout(post("/api/checkout", bad))).status).toBe(400);
    }
    for (const [name, value] of [["ACCESS_SECRET", "short"], ["STRIPE_SECRET_KEY", ""], ["STRIPE_PRICE_YEARLY", ""], ["SITE_URL", ""], ["SUPABASE_URL", ""], ["SUPABASE_SECRET_KEY", ""]]) {
      const before = process.env[name];
      vi.stubEnv(name, value);
      expect((await checkout(post("/api/checkout"))).status, name).toBe(503);
      vi.stubEnv(name, before);
    }
    expect(stripe.sent).toHaveLength(0);
  });

  it("never opens two payable pages, on two tabs or two devices", async () => {
    await join();
    const [a, b] = await Promise.all([buy(), buy()]);
    expect(a).toBe(b);
    useDevice(new Map());
    await enter();
    expect(await buy()).toBe(a);
    expect(stripe.sessions.size).toBe(1);
    await buy({ interval: "monthly" });
    expect([...stripe.sessions.values()].map((s) => s.status)).toEqual(["expired", "open"]);
    expect(new Set([...stripe.sessions.values()].map((s) => s.customer)).size).toBe(1);
  });

  it("never sells a second subscription, even to someone who paid and closed the tab", async () => {
    await join();
    await buy();
    stripe.pay();
    expect(await buy()).toBe("/today");
    expect(await buy({ interval: "monthly" })).toBe("/today");
    expect(stripe.sessions.size).toBe(1);
  });

  it("works on every device of the account and on no other account", async () => {
    await join();
    await subscribe();
    useDevice(new Map());
    await enter();
    expect(await paid()).toBe(true);
    useDevice(new Map());
    await join("b@example.com");
    expect(await paid()).toBe(false);
    expect(await back()).toContain("unpaid");
  });

  it("ends, and can start again", async () => {
    await join();
    const sub = await subscribe();
    sub.status = "canceled";
    expect(await paid()).toBe(true); // the copy is a few seconds old
    await age(301);
    expect(await paid()).toBe(false);
    expect(await plan()).toBe(402);
    await subscribe({ interval: "monthly" });
    expect(await paid()).toBe(true);
  });

  it("allows a week for a failed renewal, and sends the buyer to fix the card", async () => {
    await join();
    const sub = await subscribe();
    sub.status = "past_due";
    await age(301);
    expect(await paid()).toBe(true);
    sub.items.data[0].current_period_start = nowSeconds() - 8 * DAY;
    await age(301);
    expect(await paid()).toBe(false);
    expect(await buy()).toBe("https://billing.stripe.com/p/home");
    sub.status = "active";
    await age(31);
    expect(await paid()).toBe(true);
  });

  it("trusts the last answer for a week while Stripe is down", async () => {
    await join();
    await subscribe();
    stripe.down = true;
    await age(6 * DAY);
    expect(await paid()).toBe(true);
    await age(8 * DAY);
    expect(await paid()).toBe(false);
  });

  it("gives test purchases no value on the live site", async () => {
    await join();
    await subscribe();
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await paid()).toBe(false);
    await buy();
    expect(stripe.sent.filter((s) => s.path === "customers")).toHaveLength(2);
    expect((await row((await who()).user!)).stripe_customer).toMatch(/^live:/);
  });

  it("offers pretend purchases only locally and without a Stripe key", async () => {
    await join();
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("TEST_CHECKOUT", "true");
    expect(await buy()).toBe("/success");
    expect(await paid()).toBe(true);
    vi.stubEnv("VERCEL", "1");
    expect(await paid()).toBe(false);
    expect((await checkout(post("/api/checkout"))).status).toBe(503);
  });

  it("limits new plans each month", async () => {
    await join();
    await subscribe();
    await supabase.pg.exec(`update public.accounts set plans_month = '${new Date().toISOString().slice(0, 7)}', plans_used = 29`);
    expect((await Promise.all([plan(), plan(), plan()])).sort()).toEqual([200, 403, 403]);
    await supabase.pg.exec("update public.accounts set plans_month = '2020-01'");
    expect(await plan()).toBe(200);
  });

  it("refuses unhealthy and damaged answers", async () => {
    await join();
    await subscribe();
    expect(await plan({ goalWeightKg: 45 })).toBe(422);
    expect(await plan({ age: 12 })).toBe(400);
  });
});

describe("webhooks", () => {
  it("bring the account up to date at once, for all four events", async () => {
    await join();
    const { user } = await who();
    await buy();
    const sub = stripe.pay();
    const status = async () => (await row(user!)).subscription_status;
    expect(await hook(event("checkout.session.completed", sub.customer))).toBe(200);
    expect(await status()).toBe("active");
    sub.cancel_at_period_end = true;
    await hook(event("customer.subscription.updated", sub.customer));
    expect((await row(user!)).cancels_at).not.toBeNull();
    expect(await paid()).toBe(true); // until the period ends
    sub.status = "past_due";
    await hook(event("invoice.payment_failed", sub.customer));
    expect(await status()).toBe("past_due");
    sub.status = "canceled";
    await hook(event("customer.subscription.deleted", sub.customer));
    expect(await paid()).toBe(false);
    // An old event that arrives late changes nothing: the present is looked up.
    await hook(event("checkout.session.completed", sub.customer));
    expect(await paid()).toBe(false);
  });

  it("ask Stripe to try again when the account could not be updated", async () => {
    await join();
    const sub = await subscribe();
    stripe.down = true;
    expect(await hook(event("customer.subscription.updated", sub.customer))).toBe(503);
    supabase.down = true;
    expect(await hook(event("customer.subscription.updated", sub.customer))).toBe(503);
  });

  it("ignore strangers, other events and damaged ones", async () => {
    expect(await hook(event("customer.subscription.updated", "cus_unknown"))).toBe(200);
    expect(await hook(event("customer.subscription.updated", "cus_x"), "whsec_wrong")).toBe(400);
    for (const e of [null, 1, "x", [], {}, event("charge.refunded", "cus_1"), event("customer.subscription.updated", { id: 1 }), event("customer.subscription.updated", "x' or 1")]) expect(billingCustomer(e)).toBeNull();
    const old = `t=${nowSeconds() - 600},v1=00`;
    for (const header of [null, "", "t=1", old, "v1=abc"]) expect(validSignature("{}", header, "whsec_x")).toBe(false);
  });
});

describe("cancelling", () => {
  it("opens Stripe's portal for the signed-in account only", async () => {
    expect((await portal(post("/api/portal"))).status).toBe(401);
    await join();
    expect((await portal(post("/api/portal"))).status).toBe(404);
    const sub = await subscribe();
    expect(await urlOf(await portal(post("/api/portal")))).toBe("https://billing.stripe.com/p/home");
    expect(await urlOf(await portal(post("/api/portal", { cancel: true, customer: "cus_other" })))).toBe("https://billing.stripe.com/p/cancel");
    const { form } = stripe.sent.at(-1)!;
    expect(form!.get("customer")).toBe(sub.customer);
    expect(form!.get("flow_data[subscription_cancel][subscription]")).toBe(sub.id);
    stripe.noPortalFlow = true; // already cancelled
    expect(await urlOf(await portal(post("/api/portal", { cancel: true })))).toBe("https://billing.stripe.com/p/home");
  });
});

describe("deleting an account", () => {
  const remove = async (body: object = { confirm: "DELETE" }) => (await removeAccount(post("/x", body))).status;

  it("ends the subscription, then deletes everything", async () => {
    await join();
    const sub = await subscribe();
    const id = (await who()).user!;
    await sync(post("/x", { user: id, since: 0, changes: { "log:2027-01-01:water": 3 } }));
    expect(await remove({})).toBe(400);
    expect(await remove()).toBe(200);
    expect(sub.status).toBe("canceled");
    expect(jar.size).toBe(0);
    expect(supabase.users.size).toBe(0);
    for (const table of ["accounts", "entries"]) expect((await supabase.pg.query(`select 1 from public.${table}`)).rows).toHaveLength(0);
  });

  it("never leaves a payment page open behind it", async () => {
    await join();
    await buy();
    stripe.noExpire = true;
    expect(await remove()).toBe(502);
    expect(supabase.users.size).toBe(1);
    stripe.noExpire = false;
    expect(await remove()).toBe(200);
    expect(() => stripe.pay()).toThrow();
  });

  it("closes a payment page that another tab was just opening", async () => {
    await join();
    const id = (await who()).user!;
    let updates = 0;
    supabase.before = async (_, path) => {
      if (path.endsWith("/update_account") && ++updates === 2) await supabase.pg.query("delete from auth.users where id = $1", [id]);
    };
    expect((await checkout(post("/api/checkout"))).status).toBe(401);
    expect(stripe.lastSession().status).toBe("expired");
  });

  it("keeps the account when the subscription could not be ended", async () => {
    await join();
    await subscribe();
    stripe.down = true;
    expect(await remove()).toBe(502);
    expect(supabase.users.size).toBe(1);
  });
});

describe("syncing", () => {
  /** A phone or laptop, with the same steps as lib/store.tsx. */
  class Device {
    cookies = new Map<string, string>();
    state: AppState = { ...emptyState(), access: "paid" };
    rev = 0;
    saved: Entries = {};
    constructor(public user: string) {}
    async sync(during?: () => void, answerLost = false) {
      useDevice(this.cookies);
      const sent = toEntries(this.state);
      const changes = changesSince(this.saved, sent);
      this.saved = markSent(this.saved, changes);
      const res = await sync(post("/api/sync", { user: this.user, since: this.rev, changes }));
      expect(res.status).toBe(200);
      if (answerLost) return;
      const answer = await json<{ rev: number; entries: Entries }>(res);
      during?.();
      const m = merge(answer.entries, this.saved, sent, toEntries(this.state));
      this.saved = m.saved;
      this.rev = answer.rev;
      this.state = fromEntries(m.now, this.state);
    }
    log(date: string, patch: object) {
      this.state = { ...this.state, logs: { ...this.state.logs, [date]: { ...(this.state.logs[date] ?? { date, stepsDone: false }), ...patch } } };
    }
    eat(day: number, slot: string, eaten = true) {
      this.state = { ...this.state, plan: this.state.plan.map((d) => (d.dayNumber !== day ? d : { ...d, meals: d.meals.map((m) => (m.slot === slot ? { ...m, eaten } : m)) })) };
    }
    async newPlan(planId: string, change: object = {}) {
      useDevice(this.cookies);
      const made = await json<Pick<AppState, "targets" | "plan">>(await makePlan(post("/api/plan", { ...ANSWERS, ...change })));
      const profile = { ...ANSWERS, ...change, id: "user-1", units: "imperial", createdAt: "2027-01-01T00:00:00.000Z" } as UserProfile;
      this.state = { ...this.state, planId, profile, ...made, groceryChecks: {}, adjustments: [] };
    }
  }
  const twoDevices = async () => {
    await join();
    await subscribe();
    const user = (await who()).user!;
    const phone = new Device(user);
    phone.cookies = jar;
    const laptop = new Device(user);
    useDevice(laptop.cookies);
    await enter();
    return { phone, laptop, user };
  };
  const D = "2027-01-01";

  it("carries everything to a second device", async () => {
    const { phone, laptop } = await twoDevices();
    for (const mealsPerDay of [3, 2]) {
      await phone.newPlan(`plan-${mealsPerDay}`, { mealsPerDay });
      phone.eat(1, "lunch");
      phone.log(D, { steps: 5000, weightKg: 79.4, water: 2, workout: true, forgiven: true });
      phone.state.groceryChecks = { "0:greek yogurt|cup": true };
      phone.state.adjustments = [{ decidedOn: D, startsOn: "2027-01-02", approved: true, calorieTarget: 1500, stepTarget: 8000 }];
      await phone.sync();
      await laptop.sync();
      expect(laptop.state).toEqual(phone.state);
      expect(changesSince(phone.saved, toEntries(phone.state))).toEqual({}); // settled: nothing to send again
      expect(changesSince(laptop.saved, toEntries(laptop.state))).toEqual({});
    }
  });

  it("keeps changes made on both devices while apart", async () => {
    const { phone, laptop } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    await laptop.sync();
    phone.eat(1, "breakfast");
    phone.log(D, { water: 3 });
    laptop.eat(1, "dinner");
    laptop.log(D, { steps: 9000, stepsDone: true });
    await phone.sync();
    await laptop.sync();
    await phone.sync();
    expect(phone.state).toEqual(laptop.state);
    expect(phone.state.plan[0].meals.filter((m) => m.eaten).map((m) => m.slot)).toEqual(["breakfast", "dinner"]);
    expect(phone.state.logs[D]).toMatchObject({ water: 3, steps: 9000, stepsDone: true });
  });

  it("carries undone things too", async () => {
    const { phone, laptop } = await twoDevices();
    await phone.newPlan("p");
    phone.log(D, { stepsDone: true, workout: true });
    phone.state.groceryChecks = { "0:eggs|count": true };
    await phone.sync();
    await laptop.sync();
    laptop.log(D, { stepsDone: false, workout: false });
    laptop.state = { ...laptop.state, groceryChecks: {} };
    await laptop.sync();
    await phone.sync();
    expect(phone.state.groceryChecks).toEqual({});
    expect(phone.state.logs[D]?.stepsDone ?? false).toBe(false);
  });

  it("keeps a tap made while a sync was under way", async () => {
    const { phone } = await twoDevices();
    await phone.newPlan("p");
    phone.log(D, { water: 1 });
    await phone.sync(() => phone.log(D, { water: 2 }));
    expect(phone.state.logs[D].water).toBe(2);
    expect(changesSince(phone.saved, toEntries(phone.state))).toEqual({ [`log:${D}:water`]: 2 });
  });

  it("keeps an undo when the answer to the first try got lost", async () => {
    const { phone, laptop } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    phone.log(D, { workout: true, water: 1 });
    phone.eat(1, "lunch");
    await phone.sync(undefined, true); // saved, but the phone never hears it
    phone.log(D, { workout: false, water: undefined });
    phone.eat(1, "lunch", false);
    await phone.sync();
    await laptop.sync();
    for (const { state } of [phone, laptop]) {
      expect(state.logs[D]?.workout ?? false).toBe(false);
      expect(state.logs[D]?.water).toBeUndefined();
      expect(state.plan[0].meals.some((m) => m.eaten)).toBe(false);
    }
  });

  it("joins what two tabs logged offline", () => {
    const before = { "log:a:water": 1, "log:a:steps": 5, "log:a:workout": true };
    const mine = { ...before, "log:a:weightKg": 80, "log:a:steps": 6 };
    const other = { "log:a:water": 2, "log:a:steps": 7 };
    expect(mergeTab(before, other, mine)).toEqual({ "log:a:water": 2, "log:a:weightKg": 80, "log:a:steps": 6 });
  });

  it("does not let an old plan leak into a new one", async () => {
    const { phone, laptop, user } = await twoDevices();
    await phone.newPlan("old");
    await phone.sync();
    await laptop.sync();
    laptop.eat(1, "lunch"); // offline, on the old plan
    laptop.log(D, { water: 4 });
    await phone.newPlan("new", { dietPreference: "vegetarian" });
    await phone.sync();
    await laptop.sync();
    await phone.sync();
    expect(laptop.state).toEqual(phone.state);
    expect(laptop.state.planId).toBe("new");
    expect(laptop.state.logs[D].water).toBe(4);
    const { rows } = await supabase.pg.query("select 1 from public.entries where user_id = $1 and key like 'meal:old:%'", [user]);
    expect(rows).toHaveLength(0);
  });

  it("keeps people apart", async () => {
    const { phone, user } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    useDevice(new Map());
    const ask = async (body: object) => sync(post("/api/sync", { user, since: 0, changes: {}, ...body }));
    expect((await ask({})).status).toBe(401);
    await join("b@example.com");
    expect((await ask({})).status).toBe(409);
    const own = (await who()).user!;
    expect(await json(await ask({ user: own }))).toEqual({ rev: 0, entries: {} });
    expect((await ask({ user: own, changes: { "log:2027-01-01:water": 1 } })).status).toBe(402);
  });

  it("lets lapsed subscribers read but not add", async () => {
    const { phone, user } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    [...stripe.subs.values()][0].status = "canceled";
    await age(301);
    useDevice(phone.cookies);
    const res = await sync(post("/x", { user, since: 0, changes: {} }));
    expect(Object.keys((await json<{ entries: object }>(res)).entries)).toContain("core");
    expect((await sync(post("/x", { user, since: 0, changes: { "log:2027-01-01:water": 1 } }))).status).toBe(402);
  });

  it("saves nothing damaged or made up", async () => {
    const { phone, user } = await twoDevices();
    await phone.newPlan("p");
    const core = toEntries(phone.state).core as Record<string, object>;
    useDevice(phone.cookies);
    const send = async (changes: unknown, since: unknown = 0) => (await sync(post("/x", { user, since, changes }))).status;
    const bad: Entries[] = [
      { junk: 1 }, { "log:2027-01-01:notes": "x" }, { "log:2027-13-01:water": 1 }, { "log:2027-01-01:water": 1.5 }, { "log:2027-01-01:water": 999 },
      { "log:2027-01-01:water:x": 1 }, { "log:2027-01-01:weightKg": "80" }, { "log:__proto__:water": 1 }, { core: null }, { core: { ...core, extra: "x".repeat(1000) } },
      { core: { ...core, profile: { ...core.profile, age: 12 } } }, { core: { ...core, profile: { ...core.profile, bio: "x" } } }, { "meal:p:31:lunch": null },
      { "meal:p:1:lunch": { mealId: "nope", originalMealId: "nope", swapCount: 0, eaten: true } }, { "meal:p:1:lunch": null }, { "grocery:p:0:eggs": "yes" },
      { [`grocery:p:0:${"x".repeat(400)}`]: true }, { "adjust:p": [{}] }, { "grocery:p:0": true },
    ];
    for (const changes of [...bad, null, [], "x"]) expect(await send(changes), JSON.stringify(changes)).toBe(400);
    for (const since of [-1, 1.5, "0", null]) expect(await send({}, since)).toBe(400);
    expect((await sync(post("/x", { user, since: 0, changes: { "grocery:p:0:x": "x".repeat(400_000) } }))).status).toBe(413);
    expect((await supabase.pg.query("select 1 from public.entries")).rows).toHaveLength(0);
  });
});

describe("the database", () => {
  it("is closed to browsers, even with a valid sign-in", async () => {
    await join();
    const calls = ["select * from public.accounts", "select * from public.entries", "select * from public.attempts", "select public.get_account(gen_random_uuid())",
      "select public.sync_entries(gen_random_uuid(), 0, '{}')", "select public.update_account(gen_random_uuid(), '{}')", "select public.open_account(gen_random_uuid(), 'x')",
      "select public.use_plan(gen_random_uuid(), 'x', 1)", "select public.take_attempt('x', 1, 1)", "select public.get_account_by_customer('x')",
      "select public.session_of('x')", "select public.end_sessions(gen_random_uuid())"];
    for (const role of ["anon", "authenticated"]) {
      for (const q of calls) {
        await expect(supabase.pg.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.exec(q); }), `${role}: ${q}`).rejects.toThrow(/permission denied/);
      }
    }
  });

  it("changes only the fields it is given", async () => {
    await join();
    const { user } = await who();
    await supabase.pg.query("select public.update_account($1, $2)", [user, JSON.stringify({ checkout: "cs_1", rev: 99, id: "00000000-0000-0000-0000-000000000000", email: "x" })]);
    expect(await row(user!)).toMatchObject({ id: user, email: "a@example.com", checkout: "cs_1", rev: 0, google_linked: false });
  });
});

describe("limits", () => {
  it("counts a home's IPv6 addresses as one visitor", () => {
    expect(network("2001:db8::1")).toBe(network("2001:0db8:0:0:ffff::9"));
    expect(network("2001:db8:1::1")).not.toBe(network("2001:db8:2::1"));
  });
  it("renews a sign-in that is getting old", async () => {
    await join();
    const { user } = await who();
    jar.set(SESSION_COOKIE, issueSession(user!, 0, Date.now() - 40 * DAY * 1000));
    await access(get("/api/access"));
    expect(Date.now() - readSession(jar.get(SESSION_COOKIE))!.at).toBeLessThan(10_000);
  });
});

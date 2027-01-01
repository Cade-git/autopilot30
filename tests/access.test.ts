import { createHmac } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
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
import { billingCustomer } from "@/lib/server/billing";
import { network } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { emptyState } from "@/lib/state";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { changesSince, fromEntries, markSent, merge, mergeTab, toEntries } from "@/lib/sync";
import type { Entries } from "@/lib/sync";
import type { AppState, UserProfile } from "@/lib/types";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { FakeStripe, nowSeconds } from "./fakeStripe";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const ANSWERS = {
  sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
  activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01",
};
const DAY = 86_400;
const PASSWORD = "long enough";
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = (path: string) => new Request(`http://site.test${path}`);
const json = async <T,>(res: Response) => (await res.json()) as T;
const who = async () => json<{ paid: boolean; user: string | null }>(await access(get("/api/access")));
const paid = async () => (await who()).paid;
const plan = async (change: object = {}) => (await makePlan(post("/api/plan", { ...ANSWERS, ...change, library: "test" }))).status;
const urlOf = async (res: Response) => (await json<{ url: string }>(res)).url;
const buy = async (body: unknown = {}) => urlOf(await checkout(post("/api/checkout", body)));
const back = async () => (await comeBack(get("/api/checkout/return"))).headers.get("location");
const join = async (email = "a@example.com", password: unknown = PASSWORD) => (await signup(post("/api/auth/signup", { ...AGREED, email, password }))).status;
const enter = async (email = "a@example.com", password: unknown = PASSWORD) => (await signin(post("/api/auth/signin", { email, password }))).status;
const row = async (id: string) => (await supabase.pg.query<Record<string, unknown>>("select * from public.subscriptions s join public.profiles p using (user_id) where user_id = $1", [id])).rows[0];
/** The token inside this device's cookies: what somebody could take out of their own browser. */
const tokenOf = () => {
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token;
};
const useDevice = (other: Map<string, string>) => { jar = other; };
/** Pretends the copy of the subscription was read a while ago. */
const age = (seconds: number) => supabase.pg.exec(`update public.subscriptions set checked_at = now() - interval '${seconds} seconds'`);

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
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (String(url).startsWith(SUPABASE) ? supabase : stripe).fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", STRIPE_SECRET_KEY: "sk_test_x",
    STRIPE_PRICE_YEARLY: "price_year", STRIPE_PRICE_MONTHLY: "price_month", STRIPE_WEBHOOK_SECRET: "whsec_x",
    SITE_URL: "https://real.example", TEST_CHECKOUT: "",
    NEXT_PUBLIC_PAYWALL_ENABLED: "true",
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
    expect(supabase.sent.find((x) => x.path.endsWith("/admin/users"))!.body.email_confirm).toBe(true);
    await signout(post("/api/auth/signout"));
    expect((await who()).user).toBeNull();
    expect(await enter("a@example.com")).toBe(200);
    expect((await who()).user).toBe(user);
  });

  it("names the signed-in person in a header, nobody else, and never in an answer that can be kept", async () => {
    await join();
    const mine = new Map(jar);
    const { user } = await who();
    const ask = async () => {
      const res = await access(get("/api/access"));
      expect(res.headers.get("cache-control"), String(res.status)).toBe("no-store");
      return [res.status, res.headers.get("x-user")];
    };
    expect(await ask()).toEqual([200, user]);
    supabase.down = true;
    expect(await ask()).toEqual([503, null]);
    supabase.down = false;
    jar = new Map();
    expect(await ask()).toEqual([200, null]);
    jar = new Map([[SESSION_COOKIE, mine.get(SESSION_COOKIE)!.slice(0, 80)]]);
    expect(await ask()).toEqual([200, null]);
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

  it("ignores forged and damaged cookies", async () => {
    await join();
    const good = jar.get(SESSION_COOKIE)!;
    const forged = (sub: string) => `base64-${Buffer.from(JSON.stringify({
      access_token: `x.${Buffer.from(JSON.stringify({ sub, session_id: "00000000-0000-0000-0000-000000000000", exp: nowSeconds() + 999 })).toString("base64url")}.x`,
      refresh_token: "x", expires_at: nowSeconds() + 999, token_type: "bearer", user: { id: sub },
    })).toString("base64url")}`;
    for (const bad of [forged((await who()).user!), "x", "base64-", "base64-e30", good.slice(0, 80)]) {
      jar = new Map([[SESSION_COOKIE, bad]]);
      expect((await who()).user, bad).toBeNull();
      expect(await plan()).toBe(402);
    }
  });

  it("keeps its cookies out of reach of scripts", async () => {
    await join();
    const page = await proxy(new NextRequest("https://real.example/", { headers: { cookie: `${SESSION_COOKIE}=x` } }));
    expect(page.headers.get("content-security-policy")).toContain("connect-src 'self'");
    expect(page.headers.get("content-security-policy")).toContain("base-uri 'self'");
    supabase.lasts = 30; // about to run out
    await enter();
    const old = jar.get(SESSION_COOKIE)!;
    supabase.lasts = 3600;
    const res = await proxy(new NextRequest("https://real.example/today", { headers: { cookie: `${SESSION_COOKIE}=${old}` } }));
    const fresh = res.cookies.get(SESSION_COOKIE)!;
    expect(fresh.value).not.toBe(old);
    expect(fresh).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(fresh.maxAge).toBeGreaterThan(300 * DAY);
    // The page being opened already gets the renewed sign-in.
    expect(res.headers.get("x-middleware-request-cookie")).toContain(fresh.value);
    jar.set(SESSION_COOKIE, fresh.value);
    expect((await who()).user).not.toBeNull();
  });

  it("signs out for good, even for a copied cookie", async () => {
    await join();
    const copy = new Map(jar);
    await signout(post("/api/auth/signout"));
    expect(jar.size).toBe(0);
    useDevice(copy);
    expect((await who()).user).toBeNull();
  });

  it("signs this device out while Supabase is down", async () => {
    await join();
    supabase.down = true;
    expect((await signout(post("/api/auth/signout"))).status).toBe(200);
    expect(jar.size).toBe(0);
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
      await signout(post("/api/auth/signout"));
      // The attack's cookie arrives only after the owner has come in.
      let release = () => {};
      const held = new Promise<void>((done) => { release = done; });
      const real = supabase.fetch;
      let first = true;
      supabase.fetch = async (input, init) => {
        const res = await real(input, init);
        if (first && String(input).includes("grant_type=password")) { first = false; await held; }
        return res;
      };
      const intruder = jar;
      const attack = enter("victim@example.com");
      await vi.waitFor(() => expect(first).toBe(false));
      useDevice(new Map());
      await start();
      await finish(await supabase.google("victim@example.com"));
      supabase.fetch = real;
      useDevice(intruder);
      release();
      await attack;
      expect((await who()).user).toBeNull();
    });
    it("with a sign-up that is not finished", async () => {
      await interrupt("/token", () => join("victim@example.com"));
    });
  });

  it("starts over when the old password could not be retired", async () => {
    await join("victim@example.com", "attacker's password");
    useDevice(new Map());
    await start();
    supabase.before = (method, path) => { if (method === "PUT" && path.includes("/admin/users/")) throw new TypeError("connection lost"); };
    expect(await finish(await supabase.google("victim@example.com"))).toBe("/login?problem=google");
    expect((await who()).user).toBeNull();
    supabase.before = null;
    await start();
    await finish(await supabase.google("victim@example.com"));
    expect((await who()).user).not.toBeNull();
    expect(await enter("victim@example.com", "attacker's password")).toBe(401);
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

  it("counts once the password is changed, even when signing in right after fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await join();
    const { user } = await who();
    const intruder = jar;
    useDevice(new Map());
    await forgot(post("/x", { email: "a@example.com" }));
    supabase.before = (_, path) => { if (path.endsWith("/token")) throw new TypeError("connection lost"); };
    // The link is used up, so an error here would send them into "this link was already used".
    expect((await reset(post("/x", { token: `token-${user}`, password: "a new password" }))).status).toBe(200);
    supabase.before = null;
    log.mockRestore();
    expect((await who()).user).toBeNull();
    expect(await enter("a@example.com", "a new password")).toBe(200);
    useDevice(intruder);
    expect((await who()).user).toBeNull();
  });

  it("owns up when the email service refuses, and logs why without the address", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    supabase.before = (_, path) => { if (path.endsWith("/recover")) throw new TypeError("mail is down"); };
    const res = await forgot(post("/x", { email: "a@example.com" }));
    supabase.before = null;
    expect([res.status, await res.json()]).toEqual([502, { error: "email_failed" }]);
    expect(log.mock.calls.flat().join(" ")).toContain("Supabase refused a password reset email");
    expect(log.mock.calls.flat().join(" ")).not.toContain("a@example.com");
    log.mockRestore();
    expect(await (await forgot(post("/x", { email: "a@example.com" }))).json()).toEqual({ error: "slow_down" });
  });

  it("does not say who has an account", async () => {
    await join();
    const ask = async (email: string) => { const r = await forgot(post("/x", { email })); return [r.status, await r.text()]; };
    for (let i = 0; i < 2; i++) expect(await ask("a@example.com")).toEqual(await ask("nobody@example.com"));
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
    expect(saved).toMatchObject({ status: "active", plan_interval: "yearly", livemode: false });
    expect(String(saved.stripe_subscription_id)).toMatch(/^sub_/);
    expect(saved.current_period_end).not.toBeNull();
  });

  it("sells nothing unclear, and nothing while a setting is missing", async () => {
    await join();
    for (const bad of [{ interval: "weekly" }, { interval: 1 }, { interval: null }, { plan: "monthly" }, [1], "monthly"]) {
      expect((await checkout(post("/api/checkout", bad))).status).toBe(400);
    }
    for (const [name, value] of [["SUPABASE_PUBLISHABLE_KEY", ""], ["STRIPE_SECRET_KEY", ""], ["STRIPE_PRICE_YEARLY", ""], ["SITE_URL", ""], ["SUPABASE_URL", ""], ["SUPABASE_SECRET_KEY", ""]]) {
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
    expect(await row((await who()).user!)).toMatchObject({ livemode: true, stripe_subscription_id: null, status: null });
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
    await supabase.pg.exec(`update public.subscriptions set plans_month = '${new Date().toISOString().slice(0, 7)}', plans_used = 29`);
    expect((await Promise.all([plan(), plan(), plan()])).sort()).toEqual([200, 403, 403]);
    await supabase.pg.exec("update public.subscriptions set plans_month = '2020-01'");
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
    const status = async () => (await row(user!)).status;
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

describe("the card and invoices page", () => {
  it("opens Stripe's portal for the signed-in account only", async () => {
    expect((await portal(post("/api/portal"))).status).toBe(401);
    await join();
    expect((await portal(post("/api/portal"))).status).toBe(404);
    const sub = await subscribe();
    expect(await urlOf(await portal(post("/api/portal")))).toBe("https://billing.stripe.com/p/home");
    expect(await urlOf(await portal(post("/api/portal", { customer: "cus_other" })))).toBe("https://billing.stripe.com/p/home");
    expect(stripe.sent.at(-1)!.form!.get("customer")).toBe(sub.customer);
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
    for (const table of ["profiles", "subscriptions", "daily_logs", "grocery_checks"]) expect((await supabase.pg.query(`select 1 from public.${table}`)).rows).toHaveLength(0);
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
      if (path.endsWith("/save_subscription") && ++updates === 2) await supabase.pg.query("delete from auth.users where id = $1", [id]);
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
      const res = await sync(post("/api/sync", { v: 2, user: this.user, since: this.rev, changes }));
      expect(res.status).toBe(200);
      if (answerLost) return;
      const answer = await json<{ rev: number; entries: Entries }>(res);
      during?.();
      const m = merge(answer.entries, this.saved, sent, toEntries(this.state), changes);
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
      const made = await json<Pick<AppState, "targets" | "plan">>(await makePlan(post("/api/plan", { ...ANSWERS, ...change, library: "test" })));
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
    expect(changesSince(phone.saved, toEntries(phone.state))).toMatchObject({ [`log:${D}:water`]: 2 });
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
    const { rows } = await supabase.pg.query<{ meals_eaten: object }>("select meals_eaten from public.daily_logs where user_id = $1", [user]);
    expect(rows).toHaveLength(30);
    expect(rows.every((d) => Object.keys(d.meals_eaten).length === 0)).toBe(true);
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
      { junk: 1 }, { "log:2027-01-01:notes": "x" }, { "log:2027-13-01:water": 1 }, { "log:2027-01-01:water": 1.5 }, { "log:2027-01-01:water": 5 }, { core: { ...core, profile: { ...core.profile, createdAt: "yesterday" } } },
      { "log:2027-01-01:water:x": 1 }, { "log:2027-01-01:weightKg": "80" }, { "log:__proto__:water": 1 }, { core: null }, { core: { ...core, extra: "x".repeat(1000) } },
      { core: { ...core, profile: { ...core.profile, age: 12 } } }, { core: { ...core, profile: { ...core.profile, bio: "x" } } }, { "meal:p:31:lunch": null },
      { "meal:p:1:lunch": { mealId: "nope", originalMealId: "nope", swapCount: 0, eaten: true } }, { "grocery:p:0:eggs": "yes" },
      { [`grocery:p:0:${"x".repeat(400)}`]: true }, { "adjust:p": [{}] }, { "grocery:p:0": true },
    ];
    for (const changes of [...bad, null, [], "x"]) expect(await send(changes), JSON.stringify(changes)).toBe(400);
    const malformed = await sync(post("/x", { user, since: 0, changes: { "meal:p:1:lunch": { mealId: "nope", originalMealId: "nope", swapCount: 0, eaten: true } } }));
    expect(malformed.status).toBe(400);
    expect(await json(malformed)).toEqual({ error: "bad_entry", key: "meal:p:1:lunch" });
    for (const since of [-1, 1.5, "0", null]) expect(await send({}, since)).toBe(400);
    expect((await sync(post("/x", { user, since: 0, changes: { "grocery:p:0:x": "x".repeat(400_000) } }))).status).toBe(413);
    expect((await supabase.pg.query("select 1 from public.daily_logs")).rows).toHaveLength(0);
  });

  it("accepts a null meal as a slot deletion", async () => {
    const { phone, user } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    useDevice(phone.cookies);
    const res = await sync(post("/x", { user, since: phone.rev, changes: { "meal:p:1:breakfast": null } }));
    expect(res.status).toBe(200);
    const { rows } = await supabase.pg.query<{ plan: Record<string, Record<string, string>> }>("select plan from public.profiles where user_id = $1", [user]);
    expect(rows[0].plan["1"].breakfast).toBeUndefined();
    expect(rows[0].plan["1"].lunch).toBeTruthy();
  });

  it("syncs a 3 to 2+snack rebuild and later restores breakfast", async () => {
    const { phone, laptop, user } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    const today = "2027-01-07";
    const two = rebuildUpcomingPlan(phone.state, today, { ...phone.state.profile!, mealsPerDay: 2 });
    expect(two).not.toBe("unhealthy");
    phone.state = two as AppState;
    const pending = changesSince(phone.saved, toEntries(phone.state));
    expect(pending["meal:p:7:breakfast"]).toBeNull();
    await phone.sync();
    expect(Object.values(phone.saved).some((value) => !!value && typeof value === "object" && (value as { unsure?: unknown }).unsure === true)).toBe(false);
    expect(changesSince(phone.saved, toEntries(phone.state))).toEqual({});
    await laptop.sync();
    for (const day of phone.state.plan) {
      const slots = day.meals.map((meal) => meal.slot);
      expect(new Set(slots).size).toBe(slots.length);
      expect(day.meals.every((meal) => meal.mealId && meal.originalMealId && meal.slot)).toBe(true);
      if (day.date >= today) expect(slots).toEqual(["lunch", "dinner", "snack"]);
      else expect(slots).toContain("breakfast");
    }
    expect(laptop.state.plan.map((day) => day.meals.map((meal) => meal.slot))).toEqual(phone.state.plan.map((day) => day.meals.map((meal) => meal.slot)));
    const afterTwo = await supabase.pg.query<{ plan: Record<string, Record<string, string>> }>("select plan from public.profiles where user_id = $1", [user]);
    expect(afterTwo.rows[0].plan["7"].breakfast).toBeUndefined();
    expect(Object.keys(afterTwo.rows[0].plan["7"]).sort()).toEqual(["dinner", "lunch", "snack"]);

    const three = rebuildUpcomingPlan(phone.state, today, { ...phone.state.profile!, mealsPerDay: 3 });
    expect(three).not.toBe("unhealthy");
    phone.state = three as AppState;
    await phone.sync();
    await laptop.sync();
    for (const day of phone.state.plan) {
      const slots = day.meals.map((meal) => meal.slot);
      expect(slots).toEqual(["breakfast", "lunch", "dinner", "snack"]);
      expect(new Set(slots).size).toBe(4);
      expect(day.meals.every((meal) => meal.mealId && meal.originalMealId)).toBe(true);
    }
    expect(laptop.state.plan[6].meals.map((meal) => meal.slot)).toEqual(["breakfast", "lunch", "dinner", "snack"]);
    const afterThree = await supabase.pg.query<{ plan: Record<string, Record<string, string>> }>("select plan from public.profiles where user_id = $1", [user]);
    for (const day of ["7", "8", "30"]) {
      expect(afterThree.rows[0].plan[day].breakfast).toBeTruthy();
      expect(Object.keys(afterThree.rows[0].plan[day]).sort()).toEqual(["breakfast", "dinner", "lunch", "snack"]);
    }
  });

  it("drains a stuck pending batch of null breakfasts plus water, likes, and review", async () => {
    const { phone, user } = await twoDevices();
    await phone.newPlan("p");
    await phone.sync();
    const today = "2027-01-07";
    const two = rebuildUpcomingPlan(phone.state, today, { ...phone.state.profile!, mealsPerDay: 2 });
    expect(two).not.toBe("unhealthy");
    phone.state = {
      ...(two as AppState),
      waterTargetOz: 80,
      foodLikes: ["Salmon"],
      foodDislikes: ["Mushrooms"],
      reviewPromptShownAt: "2027-01-07T16:00:00.000Z",
      reviewSubmittedAt: "2027-01-07T16:05:00.000Z",
    };
    const pending = changesSince(phone.saved, toEntries(phone.state));
    expect(pending["meal:p:8:breakfast"]).toBeNull();
    expect(pending.waterTargetOz).toBe(80);
    expect(pending.foodLikes).toEqual(["Salmon"]);
    useDevice(phone.cookies);
    const res = await sync(post("/api/sync", { user, since: phone.rev, changes: pending }));
    expect(res.status).toBe(200);
    const pulled = await json<{ entries: Entries }>(await sync(post("/api/sync", { user, since: 0, changes: {} })));
    expect(pulled.entries.waterTargetOz).toBe(80);
    expect(pulled.entries.foodLikes).toEqual(["Salmon"]);
    expect(pulled.entries.foodDislikes).toEqual(["Mushrooms"]);
    expect(pulled.entries.reviewPromptShownAt).toBe("2027-01-07T16:00:00.000Z");
    expect(pulled.entries.reviewSubmittedAt).toBe("2027-01-07T16:05:00.000Z");
    expect(pulled.entries["meal:p:8:breakfast"]).toBeUndefined();
    expect(pulled.entries["meal:p:8:lunch"]).toBeTruthy();
    const { rows } = await supabase.pg.query<{ water_target_oz: number; food_likes: string[]; plan: Record<string, Record<string, string>> }>(
      "select water_target_oz, food_likes, plan from public.profiles where user_id = $1",
      [user],
    );
    expect(rows[0].water_target_oz).toBe(80);
    expect(rows[0].food_likes).toEqual(["Salmon"]);
    expect(rows[0].plan["8"].breakfast).toBeUndefined();
  });
});

describe("the database", () => {
  const D = "2027-01-01";
  const TABLES = ["profiles", "subscriptions", "daily_logs", "grocery_checks", "food_state"];
  /** A subscriber with a plan, a logged day and a checked grocery item. */
  const resident = async (email: string) => {
    useDevice(new Map());
    await join(email);
    await subscribe();
    const user = (await who()).user!;
    const made = await json<Pick<AppState, "plan" | "targets">>(await makePlan(post("/api/plan", { ...ANSWERS, library: "test" })));
    const state = {
      ...emptyState(), ...made, planId: "p", profile: { ...ANSWERS, id: "user-1", units: "imperial", createdAt: "2027-01-01T00:00:00.000Z" } as UserProfile,
      logs: { [D]: { date: D, stepsDone: true, steps: 8000, weightKg: 97.159485654, water: 3, workout: true } }, groceryChecks: { "0:eggs|count": true },
    } as AppState;
    state.plan[0].meals[0] = { ...state.plan[0].meals[0], eaten: true };
    state.plan[0].meals[1] = { ...state.plan[0].meals[1], mealId: state.plan[1].meals[1].mealId, swapCount: 1 };
    expect((await sync(post("/x", { v: 2, user, since: 0, changes: toEntries(state) }))).status).toBe(200);
    return { user, token: tokenOf(), state };
  };

  it("keeps each day in its own readable row", async () => {
    const { user, state } = await resident("a@example.com");
    const { rows } = await supabase.pg.query<Record<string, unknown>>("select * from public.daily_logs where user_id = $1 order by log_date", [user]);
    expect(rows).toHaveLength(30);
    const [eaten, swapped] = state.plan[0].meals;
    expect(rows[0]).toMatchObject({ day_index: 1, steps_done: true, water_bottles: 3, bonus_workout: true, meals_eaten: { [eaten.slot]: true }, meal_swaps: { [swapped.slot]: { mealId: swapped.mealId, swapCount: 1 } } });
    expect(Number(rows[0].weight_lb)).toBeCloseTo(214.2, 6);
    expect(await row(user)).toMatchObject({ sex: "female", age: 35, diet: "standard", activity: "light", plan_id: "p" });
    expect((await supabase.pg.query("select week_index, checked_items from public.grocery_checks")).rows).toEqual([{ week_index: 0, checked_items: { "eggs|count": true } }]);
  });

  it("shows and changes only your own rows", async () => {
    const other = await resident("b@example.com");
    const me = await resident("a@example.com");
    for (const table of TABLES) {
      const seen = await supabase.as<{ user_id: string }>(me.token, `select user_id from public.${table}`);
      expect(new Set(seen.map((x) => x.user_id)), table).toEqual(new Set([me.user]));
      await expect(supabase.as(null, `select * from public.${table}`), table).rejects.toThrow(/permission denied/);
    }
    const mine = async (sql: string) => (await supabase.as(me.token, sql, [other.user])).length;
    expect(await mine("update public.daily_logs set steps = 1 where user_id = $1 returning 1")).toBe(0);
    expect(await mine("update public.profiles set age = 99 where user_id = $1 returning 1")).toBe(0);
    expect(await mine("delete from public.grocery_checks where user_id = $1 returning 1")).toBe(0);
    await expect(mine("insert into public.daily_logs (user_id, log_date) values ($1, '2027-05-05')")).rejects.toThrow(/row-level security/);
    await expect(mine("update public.daily_logs set user_id = $1")).rejects.toThrow(/row-level security/);
  });

  it("lets nobody give themselves a subscription or more plans", async () => {
    await join();
    const token = tokenOf();
    const { user } = await who();
    for (const sql of [
      "update public.subscriptions set status = 'active'", "insert into public.subscriptions (user_id) values (gen_random_uuid())", "delete from public.subscriptions",
      `select public.save_subscription('${user}', '{"status":"active"}')`, `select public.get_subscription('${user}')`, "select public.get_subscription_by_customer('x')",
      `select public.count_plan('${user}', 'x', 1)`, "select public.take_attempt('x', 1, 1)", "select * from public.attempts",
      "update public.profiles set email = 'x'", "delete from public.profiles",
    ]) await expect(supabase.as(token, sql), sql).rejects.toThrow(/permission denied/);
    await expect(supabase.as(null, "select public.sync_my_data(0, '{}')")).rejects.toThrow(/permission denied/);
  });

  it("closes at once to a token whose sign-in was ended", async () => {
    await resident("b@example.com"); // stays signed in
    const { token } = await resident("a@example.com");
    expect(await supabase.as(token, "select 1 from public.daily_logs")).toHaveLength(30);
    await signout(post("/api/auth/signout"));
    for (const table of TABLES) expect(await supabase.as(token, `select 1 from public.${table}`), table).toHaveLength(0);
    expect(await supabase.as(token, "select public.sync_my_data(0, '{}') as v")).toEqual([{ v: null }]);
  });

  it("saves daily data as the person, never with the secret key", async () => {
    await resident("a@example.com");
    const saves = supabase.sent.filter((s) => s.path.endsWith("/sync_my_data_v2"));
    expect(saves).toHaveLength(1);
    expect(saves[0].headers.get("apikey")).toBe("sb_publishable_x");
    expect(saves[0].headers.get("authorization")).toBe(`Bearer ${tokenOf()}`);
  });

  it("changes only the subscription fields it is given", async () => {
    await join();
    const { user } = await who();
    await supabase.pg.query("select public.save_subscription($1, $2)", [user, JSON.stringify({ checkout_session_id: "cs_1", plans_used: 99, user_id: "00000000-0000-0000-0000-000000000000" })]);
    expect(await row(user!)).toMatchObject({ user_id: user, checkout_session_id: "cs_1", plans_used: 0, status: null });
  });

  it("can be added next to the first version's tables, and picks up accounts that already exist", async () => {
    const db = await FakeSupabase.start(`
      create table public.accounts (id uuid primary key); create table public.attempts (key text primary key, count integer not null, resets_at timestamptz not null);
      create function public.take_attempt(p_key text, p_max integer, p_seconds integer) returns boolean language sql as 'select true';
      insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'early@example.com');`);
    expect((await db.pg.query("select email from public.profiles join public.subscriptions using (user_id)")).rows).toEqual([{ email: "early@example.com" }]);
    await db.pg.close();
  });
});

describe("limits", () => {
  it("counts a home's IPv6 addresses as one visitor", () => {
    expect(network("2001:db8::1")).toBe(network("2001:0db8:0:0:ffff::9"));
    expect(network("2001:db8:1::1")).not.toBe(network("2001:db8:2::1"));
  });
});

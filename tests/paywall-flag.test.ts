import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { POST as makePlan } from "@/app/api/plan/route";
import { GET as listRecipes, POST as saveRecipe } from "@/app/api/recipes/route";
import { POST as sync } from "@/app/api/sync/route";
import { isPaywallEnabled } from "@/lib/flags";
import { hasAppAccess } from "@/lib/server/access";
import type { Account } from "@/lib/server/account";
import { emptyState } from "@/lib/state";
import { toEntries } from "@/lib/sync";
import type { AppState, UserProfile } from "@/lib/types";
import { FakeStripe } from "./fakeStripe";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const ANSWERS = {
  sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
  activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01",
};
const PASSWORD = "long enough";
const post = (pathName: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${pathName}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = (pathName: string) => new Request(`http://site.test${pathName}`);
const json = async <T,>(res: Response) => (await res.json()) as T;
const who = async () => json<{ paid: boolean; user: string | null }>(await access(get("/api/access")));
const join = async (email = "a@example.com") => (await signup(post("/api/auth/signup", { ...AGREED, email, password: PASSWORD }))).status;
const plan = async () => (await makePlan(post("/api/plan", { ...ANSWERS, library: "test" }))).status;

const unpaidAccount = (): Account => ({
  user_id: "user-1",
  email: "a@example.com",
  stripe_customer_id: null,
  stripe_subscription_id: null,
  livemode: null,
  plan_interval: null,
  status: null,
  current_period_start: null,
  current_period_end: null,
  cancels_at: null,
  checkout_session_id: null,
  checked_at: null,
});

let stripe: FakeStripe;
let supabase: FakeSupabase;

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
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("paywall flag", () => {
  it("is off unless NEXT_PUBLIC_PAYWALL_ENABLED is exactly true", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "");
    expect(isPaywallEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    expect(isPaywallEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "TRUE");
    expect(isPaywallEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "1");
    expect(isPaywallEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    expect(isPaywallEnabled()).toBe(true);
  });

  it("lets any signed-in account in when the paywall is off, and still requires Stripe when it is on", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    expect(hasAppAccess(null)).toBe(false);
    expect(hasAppAccess(unpaidAccount())).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    expect(hasAppAccess(null)).toBe(false);
    expect(hasAppAccess(unpaidAccount())).toBe(false);
  });
});

describe("free access while the paywall is off", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false"); });

  it("gives a newly signed-up account full access without a Stripe subscription", async () => {
    expect(await join()).toBe(200);
    const { user, paid } = await who();
    expect(user).not.toBeNull();
    expect(paid).toBe(true);
    expect(await plan()).toBe(200);

    const made = await json<Pick<AppState, "plan" | "targets">>(await makePlan(post("/api/plan", { ...ANSWERS, library: "test" })));
    const state = {
      ...emptyState(), ...made, access: "paid" as const, planId: "p",
      profile: { ...ANSWERS, id: "user-1", units: "imperial", createdAt: "2027-01-01T00:00:00.000Z" } as UserProfile,
    };
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries(state) }))).status).toBe(200);
    expect((await sync(post("/api/sync", { user, since: 0, changes: { "log:2027-01-01:water": 1 } }))).status).toBe(200);

    const recipe = {
      id: "cr-yogurtbowl1", title: "Yogurt bowl", slot: "breakfast", servings: 1, prepMinutes: 5,
      calories: 330, proteinG: 28, carbs: 42, fat: 5, fiber: 5,
      ingredients: [{ name: "yogurt", qty: 1, unit: "cup", aisle: "dairy_eggs" }],
      steps: ["Mix"], source: "manual", portionMultiplier: 1,
      createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z",
    };
    // Fake Supabase speaks RPC, not table REST. 402 would mean the paywall still blocked the write.
    expect((await saveRecipe(post("/api/recipes", recipe))).status).not.toBe(402);
    expect((await saveRecipe(post("/api/recipes", recipe))).status).not.toBe(401);
    expect((await listRecipes()).status).toBe(200);
  });

  it("refuses checkout with 403 and never calls Stripe while the paywall is off", async () => {
    expect(await join()).toBe(200);
    const res = await checkout(post("/api/checkout", { interval: "yearly" }));
    expect(res.status).toBe(403);
    expect(await json<{ error: string }>(res)).toEqual({ error: "paywall_disabled" });
    expect(stripe.sent).toHaveLength(0);
  });

  it("still refuses signed-out visitors and keeps accounts apart", async () => {
    expect((await who()).user).toBeNull();
    expect((await who()).paid).toBe(false);
    expect(await plan()).toBe(402);
    expect((await sync(post("/api/sync", { user: "nobody", since: 0, changes: {} }))).status).toBe(401);

    expect(await join("a@example.com")).toBe(200);
    const first = (await who()).user!;
    jar = new Map();
    expect(await join("b@example.com")).toBe(200);
    expect((await sync(post("/api/sync", { user: first, since: 0, changes: { "log:2027-01-01:water": 1 } }))).status).toBe(409);
  });

  it("sends /paywall to free sign-up or the app, and keeps the quiz preview on the device", async () => {
    const { default: PaywallPage } = await import("@/app/paywall/page");
    await expect(PaywallPage()).rejects.toThrow("REDIRECT:/signin?mode=signup");
    expect(await join()).toBe(200);
    await expect(PaywallPage()).resolves.toBeTruthy();
    expect(read("app/paywall/page.tsx")).toContain("SignedInContinue");

    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Create Free Account");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("SIGN_UP_PATH");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Start My Plan");
    expect(read("lib/store.tsx")).toContain("Sign-in must never wipe quiz answers already on this device.");
    expect(read("app/signin/page.tsx")).toContain("signedInDestination");
    expect(read("app/signin/page.tsx")).toContain("accountHasCompletedPlan");
    expect(read("app/api/auth/callback/route.ts")).toContain('if (plan) return redirectTo(`/login?next=${plan}`)');
    expect(read("app/api/auth/callback/route.ts")).toContain("readReturnPath");
  });

  it("shows free launch CTAs and hides billing lockouts", () => {
    expect(read("components/site/Ctas.tsx")).toContain("Start Free");
    expect(read("components/site/Ctas.tsx")).toContain("Create Free Account");
    expect(read("components/site/Pricing.tsx")).toContain("Start free. Follow the screen.");
    expect(read("components/site/Ctas.tsx")).toContain("Checkout isn't open yet");
    expect(read("app/settings/page.tsx")).toContain("Free access. Your plan and progress are saved to your account.");
    expect(read("app/settings/page.tsx")).toContain("isPaywallEnabled()");
    expect(read("app/account/page.tsx")).toContain("Free access. Your plan is saved to this account.");
    expect(read("app/demo/page.tsx")).toContain("DemoQuiz");
    expect(read("app/api/stripe/webhook/route.ts").length).toBeGreaterThan(0);
    expect(read("app/api/checkout/route.ts")).toContain("createCheckout");
    expect(read("components/site/PublicPaywall.tsx")).toContain("/api/checkout");
  });
});

describe("paywall gating while the flag is on", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true"); });

  it("still blocks unpaid signed-in accounts from plans and writes", async () => {
    expect(await join()).toBe(200);
    const { user, paid } = await who();
    expect(user).not.toBeNull();
    expect(paid).toBe(false);
    expect(await plan()).toBe(402);
    expect((await sync(post("/api/sync", { user, since: 0, changes: { "log:2027-01-01:water": 1 } }))).status).toBe(402);
    const { default: PaywallPage } = await import("@/app/paywall/page");
    await expect(PaywallPage()).resolves.toBeTruthy();
  });
});

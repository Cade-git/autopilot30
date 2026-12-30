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
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as sync } from "@/app/api/sync/route";
import { GET_STARTED_PATH, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/clickwrap";
import { STORAGE_KEY } from "@/lib/config";
import { applyDemoQuiz, applyLocalQuiz } from "@/lib/demoPlan";
import { createDemoState } from "@/lib/demoSeed";
import { DEMO_STORAGE_KEY } from "@/lib/demoSession";
import {
  hasCompletedQuiz,
  hasPendingQuiz,
  isPlaceholderProfile,
  planPreviewCta,
  readPendingQuiz,
  signedInDestination,
} from "@/lib/onboardingGate";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { changesForSync, changesSince, fromEntries, toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { inToCm, lbToKg } from "@/lib/units";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const TODAY = "2027-01-12";
const PASSWORD = "long enough";
const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};
const PREFS = { foodLikes: ["chicken", "berries"], foodDislikes: ["fish_seafood", "cilantro"] };
const CASE_B_PREFS = { foodLikes: ["Salmon", "Pasta"], foodDislikes: ["Mushrooms", "Tofu"] };

const post = (pathName: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${pathName}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = (pathName: string) => new Request(`http://site.test${pathName}`);
const json = async <T,>(res: Response) => (await res.json()) as T;
const who = async () => json<{ paid: boolean; user: string | null }>(await access(get("/api/access")));
const join = async (email = "a@example.com") => (await signup(post("/api/auth/signup", { ...AGREED, email, password: PASSWORD }))).status;

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
  };
}

function quizState(): AppState {
  const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, undefined, PREFS);
  if (typeof planned === "string") throw new Error("quiz");
  return planned;
}

let supabase: FakeSupabase;

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar = new Map();
  await supabase.clear();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Case A — signed-in user without a quiz", () => {
  it("treats an empty device and an empty Supabase profile as unfinished onboarding", () => {
    expect(hasCompletedQuiz(emptyState())).toBe(false);
    expect(hasCompletedQuiz(null)).toBe(false);
    expect(signedInDestination(false)).toBe("/onboarding");
    expect(signedInDestination(true)).toBe("/today");
    expect(signedInDestination(false, false)).toBe("/onboarding");
  });

  it("sends a newly signed-up account with no saved plan to /onboarding, not /today", async () => {
    expect(await join()).toBe(200);
    const { default: SignInPage } = await import("@/app/signin/page");
    await expect(SignInPage({ searchParams: Promise.resolve({ mode: "signup" }) })).resolves.toBeTruthy();
    const { default: PaywallPage } = await import("@/app/paywall/page");
    await expect(PaywallPage()).resolves.toBeTruthy();
    expect(read("components/account/SignedInContinue.tsx")).toContain('signedInDestination(false, pending)');
    // An invitation, and a household somebody joined, don't need a plan of their own. Everybody else gets the quiz.
    expect(read("components/account/SignedInContinue.tsx")).toContain('router.replace(returnTo === "/join" ? returnTo : state?.sharedDinners ? "/household" : "/onboarding")');
    expect(read("components/account/SignedInContinue.tsx")).toContain('returnTo ?? "/today"');
  });

  it("sends a signed-in account that already saved a plan to /today", async () => {
    expect(await join()).toBe(200);
    const { user } = await who();
    const state = { ...quizState(), access: "paid" as const };
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries(state) }))).status).toBe(200);
    const { default: SignInPage } = await import("@/app/signin/page");
    await expect(SignInPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/today");
  });

  it("keeps app tabs and the signed-in plan CTA from skipping the quiz or asking to sign up again", () => {
    expect(read("components/layout/AppScreen.tsx")).toContain('router.replace(state?.sharedDinners ? "/household" : "/onboarding")');
    expect(read("components/layout/AppScreen.tsx")).toContain("hasCompletedQuiz");
    for (const file of ["app/today/page.tsx", "app/meals/page.tsx", "app/groceries/page.tsx", "app/progress/page.tsx", "app/settings/page.tsx"]) {
      expect(read(file)).toContain("AppScreen");
    }
    expect(read("components/onboarding/PublicPlanPreview.tsx")).toContain("signedIn");
    expect(read("components/onboarding/PublicPlanPreview.tsx")).not.toContain('router.replace("/today")');
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Start My Plan");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("commitOnboarding");
    expect(read("lib/store.tsx")).toContain("commitOnboarding");
    expect(read("app/signin/page.tsx")).toContain("signedInDestination");
    expect(read("app/signin/page.tsx")).toContain("SignedInContinue");
  });
});

describe("Case B — quiz first, then Google or email sign-up", () => {
  it("keeps likes, dislikes, targets, and the 30-day plan in the pending quiz copy", () => {
    const planned = quizState();
    expect(hasCompletedQuiz(planned)).toBe(true);
    expect(planned.foodLikes).toEqual(PREFS.foodLikes);
    expect(planned.foodDislikes).toEqual(PREFS.foodDislikes);
    expect(planned.plan).toHaveLength(30);
    expect(planned.targets?.calorieTarget).toBeGreaterThan(0);
    const pending = readPendingQuiz(memoryStorage({ [STORAGE_KEY]: JSON.stringify(planned) }));
    expect(pending?.foodLikes).toEqual(planned.foodLikes);
    expect(pending?.foodDislikes).toEqual(planned.foodDislikes);
    expect(pending?.plan).toHaveLength(30);
  });

  it("syncs the pending quiz into Supabase on the new account and returns the same likes", async () => {
    expect(await join("quiz@example.com")).toBe(200);
    const { user } = await who();
    const state = { ...quizState(), access: "paid" as const };
    const saved = await json<{ entries: { core?: { profile?: { age: number } }; foodLikes?: string[]; foodDislikes?: string[] } }>(
      await sync(post("/api/sync", { user, since: 0, changes: toEntries(state) })),
    );
    expect(saved.entries.core?.profile?.age).toBe(35);
    const pulled = await json<{ entries: { foodLikes?: string[]; foodDislikes?: string[]; core?: { targets?: { calorieTarget: number } } } }>(
      await sync(post("/api/sync", { user, since: 0, changes: {} })),
    );
    expect(pulled.entries.foodLikes).toEqual(saved.entries.foodLikes);
    expect(pulled.entries.foodDislikes).toEqual(saved.entries.foodDislikes);
    expect(pulled.entries.foodLikes).toEqual(expect.arrayContaining(PREFS.foodLikes));
    expect(pulled.entries.foodDislikes).toEqual(expect.arrayContaining(PREFS.foodDislikes));
    expect(pulled.entries.core?.targets?.calorieTarget).toBe(state.targets?.calorieTarget);

    const { default: SignInPage } = await import("@/app/signin/page");
    await expect(SignInPage({ searchParams: Promise.resolve({ mode: "signup" }) })).rejects.toThrow("REDIRECT:/today");
  });

  it("treats a signed-out completed quiz as a real pending plan and opens /today after sign-up", () => {
    const planned = quizState();
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(planned) });
    expect(hasPendingQuiz(storage)).toBe(true);
    expect(readPendingQuiz(storage)?.foodLikes).toEqual(PREFS.foodLikes);
    expect(readPendingQuiz(storage)?.foodDislikes).toEqual(PREFS.foodDislikes);
    expect(signedInDestination(false, hasPendingQuiz(storage))).toBe("/today");
    expect(read("components/account/SignInForm.tsx")).toContain("hasPendingQuiz()");
    expect(read("components/account/SignInForm.tsx")).toContain("signedInDestination(false, true)");
    expect(read("components/account/SignedInContinue.tsx")).toContain("commitOnboarding");
    expect(read("components/account/SignedInContinue.tsx")).toContain("readPendingQuiz");
    expect(read("components/layout/AppScreen.tsx")).toContain("commitOnboarding");
    expect(read("components/layout/AppScreen.tsx")).toContain("holdForQuiz");
  });

  it("never offers Create Free Account on /onboarding/plan once the visitor is signed in", () => {
    expect(planPreviewCta(true, false)).toEqual({ label: "Start My Plan", action: "sync-today" });
    expect(planPreviewCta(false, false)).toEqual({ label: "Create Free Account", action: "signup" });
    expect(planPreviewCta(true, true)).toEqual({ label: "Continue", action: "paywall" });
    expect(read("app/onboarding/plan/page.tsx")).toContain("checkAccess");
    expect(read("app/onboarding/plan/page.tsx")).toContain("signedIn");
    expect(read("components/onboarding/PublicPlanPreview.tsx")).toContain("serverSignedIn");
    expect(read("components/onboarding/PublicPlanPreview.tsx")).toContain("accountUser");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("planPreviewCta");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Start My Plan");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain('signedIn ? "/today"');
  });

  it("lets Google callback finish on /login so /signin can keep or require the quiz", async () => {
    const start = await google(get("/api/auth/google"));
    expect(start.headers.get("location")).toContain(SUPABASE);
    const code = await supabase.google("google@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const { default: SignInPage } = await import("@/app/signin/page");
    await expect(SignInPage({ searchParams: Promise.resolve({}) })).resolves.toBeTruthy();
    expect(read("app/signin/page.tsx")).toContain("SignedInContinue");
    expect(read("lib/store.tsx")).toContain("Sign-in must never wipe quiz answers already on this device.");
    expect(read("lib/store.tsx")).toContain("mergeQuizOnSignIn");
  });

  it("puts Case B localStorage likes and dislikes on the first sync payload", () => {
    const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, undefined, CASE_B_PREFS);
    if (typeof planned === "string") throw new Error("quiz");
    const raw = JSON.stringify({ ...planned, sync: null });
    const pending = readPendingQuiz(memoryStorage({ [STORAGE_KEY]: raw }));
    expect(pending?.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(pending?.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
    const payload = toEntries({ ...pending!, access: "paid" });
    expect(payload.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(payload.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
    expect(payload.core).toBeTruthy();
    expect(changesForSync({}, { ...pending!, access: "paid" }, 0, true).foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(changesForSync({}, { ...pending!, access: "paid" }, 0, true).foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
  });

  it("round-trips Case B likes through sync and a blank-device hydrate without wiping them", async () => {
    expect(await join("caseb-prefs@example.com")).toBe(200);
    const { user } = await who();
    const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, undefined, {
      ...CASE_B_PREFS,
      favoriteMealIds: ["m01"],
    });
    if (typeof planned === "string") throw new Error("quiz");
    const local = hydrateState({
      ...planned,
      access: "paid",
      waterUnit: "cups",
      workoutMode: "gym",
    });
    const raw = JSON.stringify({ ...local, sync: null });
    const pending = readPendingQuiz(memoryStorage({ [STORAGE_KEY]: raw }));
    expect(pending?.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(pending?.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);

    const payload = changesForSync({}, pending!, 0, true);
    expect(payload.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(payload.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
    expect(payload.favorites).toEqual(["el178"]); // m01's place in today's library
    expect(payload.waterUnit).toBe("cups");
    expect(payload.workoutMode).toBe("gym");

    const saved = await json<{ rev: number; entries: { foodLikes?: string[]; foodDislikes?: string[]; waterUnit?: string; workoutMode?: string; favorites?: string[] } }>(
      await sync(post("/api/sync", { user, since: 0, changes: payload })),
    );
    expect(saved.rev).toBe(1);
    expect(saved.entries.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(saved.entries.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);

    const blank = { ...emptyState(), access: "paid" as const };
    expect(toEntries(blank).foodLikes).toEqual([]);
    expect(changesSince({}, toEntries(blank)).foodLikes).toEqual([]);
    expect(changesForSync({}, blank, 0, true)).toEqual({});

    const pulled = await json<{ rev: number; entries: Record<string, unknown> }>(
      await sync(post("/api/sync", { user, since: 0, changes: changesForSync({}, blank, 0, true) })),
    );
    expect(pulled.rev).toBe(1);
    expect(pulled.entries.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(pulled.entries.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
    expect(pulled.entries.favorites).toEqual(["el178"]);
    expect(pulled.entries.waterUnit).toBe("cups");
    expect(pulled.entries.workoutMode).toBe("gym");

    const hydrated = fromEntries(pulled.entries, blank);
    expect(hydrated.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(hydrated.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
    expect(hydrated.favoriteMealIds).toEqual(["el178"]);
    expect(hydrated.waterUnit).toBe("cups");
    expect(hydrated.workoutMode).toBe("gym");
    expect(hydrated.profile?.age).toBe(35);
    expect(hydrated.profile?.mealsPerDay).toBe(3);
    expect(read("lib/store.tsx")).toContain("changesForSync");
    expect(read("lib/sync.ts")).toContain("must pull first");
  });

  it("does not treat a blank device's empty preference defaults as account changes", async () => {
    expect(await join("blank-device@example.com")).toBe(200);
    const { user } = await who();
    const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, undefined, CASE_B_PREFS);
    if (typeof planned === "string") throw new Error("quiz");
    const state = { ...planned, access: "paid" as const };
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries(state) }))).status).toBe(200);

    const blank = { ...emptyState(), access: "paid" as const };
    expect(changesForSync({}, blank, 0, true)).toEqual({});
    const pulled = await json<{ rev: number; entries: { foodLikes?: string[]; foodDislikes?: string[] } }>(
      await sync(post("/api/sync", { user, since: 0, changes: changesForSync({}, blank, 0, true) })),
    );
    expect(pulled.rev).toBe(1);
    expect(pulled.entries.foodLikes).toEqual(CASE_B_PREFS.foodLikes);
    expect(pulled.entries.foodDislikes).toEqual(CASE_B_PREFS.foodDislikes);
  });
});

describe("demo state isolation", () => {
  it("does not treat /demo quiz data or the sample user as a real completed onboarding", () => {
    const sample = createDemoState(TODAY);
    expect(isPlaceholderProfile(sample)).toBe(true);
    expect(hasCompletedQuiz(sample)).toBe(false);

    const demoQuiz = applyDemoQuiz(emptyState(), ANSWERS, TODAY, false, PREFS);
    expect(demoQuiz).not.toBe("unhealthy");
    if (typeof demoQuiz === "string") return;
    expect(demoQuiz.profile?.id.startsWith("demo-user-")).toBe(true);
    expect(isPlaceholderProfile(demoQuiz)).toBe(true);
    expect(hasCompletedQuiz(demoQuiz)).toBe(false);
    expect(readPendingQuiz(memoryStorage({ [STORAGE_KEY]: JSON.stringify(demoQuiz) }))).toBeNull();
    expect(readPendingQuiz(memoryStorage({ [DEMO_STORAGE_KEY]: JSON.stringify(quizState()) }))).toBeNull();
    expect(hasPendingQuiz(memoryStorage({ [STORAGE_KEY]: JSON.stringify(demoQuiz) }))).toBe(false);
    expect(signedInDestination(false, hasPendingQuiz(memoryStorage({ [STORAGE_KEY]: JSON.stringify(demoQuiz) })))).toBe("/onboarding");
    expect(signedInDestination(false, hasPendingQuiz(memoryStorage()))).toBe("/onboarding");
  });

  it("keeps demo storage on a separate key and drops demo mode on real sign-in or quiz pages", () => {
    expect(STORAGE_KEY).toBe("autopilot30:v1");
    expect(DEMO_STORAGE_KEY).toBe("autopilot30:demo-state");
    expect(read("lib/store.tsx")).toContain("stopDemoSession()");
    expect(read("lib/store.tsx")).toContain("A real sign-in leaves the demo");
    expect(read("lib/store.tsx")).toContain('path === "/signin"');
    expect(read("lib/store.tsx")).toContain('path === "/onboarding"');
    expect(read("lib/onboardingGate.ts")).toContain("demo-user-");
    expect(read("components/onboarding/Onboarding.tsx")).toContain("hasCompletedQuiz");
  });
});

describe("landing page new-user CTAs", () => {
  it("sends every new-user CTA on / to /onboarding and keeps Log in on /signin", () => {
    const landing = ["components/site/SiteNav.tsx", "components/site/Hero.tsx", "components/site/Ctas.tsx", "components/site/Close.tsx", "app/page.tsx"]
      .map(read)
      .join("\n");
    expect(GET_STARTED_PATH).toBe("/onboarding");
    expect(SIGN_IN_PATH).toBe("/signin");
    expect(SIGN_UP_PATH).toBe("/signin?mode=signup");
    expect(read("components/site/Ctas.tsx")).toContain("Get Started");
    expect(read("components/site/Ctas.tsx")).toContain("href={GET_STARTED_PATH}");
    expect(read("components/site/Ctas.tsx")).not.toContain("SIGN_UP_PATH");
    expect(read("components/site/Ctas.tsx")).not.toContain('href="/signin?mode=signup"');
    expect(read("components/site/SiteNav.tsx")).toContain("href={GET_STARTED_PATH}");
    expect(read("components/site/SiteNav.tsx")).toContain("href={SIGN_IN_PATH}");
    expect(read("components/site/SiteNav.tsx")).toContain("Log in");
    expect(landing).not.toContain('href="/signin?mode=signup"');
    expect(read("app/page.tsx")).not.toContain('redirect("/demo")');
    expect(read("components/site/Ctas.tsx")).toContain('href="/signin"');
  });
});

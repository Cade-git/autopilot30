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
import { POST as agree } from "@/app/api/auth/agree/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as plan } from "@/app/api/plan/route";
import { POST as sync } from "@/app/api/sync/route";
import {
  ONBOARDING_DRAFT_KEY,
  clearOnboardingDraft,
  readOnboardingDraft,
  saveOnboardingDraft,
  type OnboardingDraftAnswers,
} from "@/lib/onboardingDraft";
import { readFileSync } from "node:fs";
import path from "node:path";
import { agreeDestination } from "@/lib/consentGate";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { emptyState } from "@/lib/state";
import { toEntries } from "@/lib/sync";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const ANSWERS: OnboardingDraftAnswers = {
  units: "imperial",
  sex: "female",
  age: "35",
  feet: "5",
  inches: "5",
  cm: "165",
  weight: "180",
  goal: "155",
  activity: "light",
  gym: false,
  diet: "everything",
  meals: 3,
  pace: "steady",
  foodDislikes: ["cilantro"],
  foodLikes: ["chicken"],
};

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
  };
}

const post = (path: string, body: unknown = {}) =>
  new Request(`http://site.test${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { host: "site.test", "Content-Type": "application/json" },
  });
const get = (path: string) => new Request(`http://site.test${path}`);
const json = async <T,>(res: Response) => (await res.json()) as T;

describe("onboarding draft and consent", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
      NEXT_PUBLIC_PAYWALL_ENABLED: "false",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps the quiz draft on consent_required, then syncs once and clears it after agree", async () => {
    const storage = memoryStorage();
    await google(get("/api/auth/google"));
    const code = await supabase.google("draft-gate@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const { user } = await json<{ user: string }>(await access(get("/api/access")));
    saveOnboardingDraft({ owner: user, step: 6, answers: ANSWERS }, storage);

    const blockedPlan = await plan(post("/api/plan", {
      sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
      activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01",
    }));
    expect(blockedPlan.status).toBe(403);
    expect(await json<{ error: string }>(blockedPlan)).toEqual({ error: "consent_required" });

    const blockedSync = await sync(post("/api/sync", { user, since: 0, changes: {} }));
    expect(blockedSync.status).toBe(403);
    expect(await json<{ error: string }>(blockedSync)).toEqual({ error: "consent_required" });
    expect(readOnboardingDraft(user, storage)?.step).toBe(6);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeTruthy();

    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);

    let syncs = 0;
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
      if (String(url).includes("/api/sync") || String(url).includes("sync_my_data")) syncs += 1;
      return realFetch(url, init);
    }));
    const saved = await sync(post("/api/sync", { user, since: 0, changes: {} }));
    expect(saved.status).toBe(200);
    expect(syncs).toBe(1);
    if (saved.ok) clearOnboardingDraft(storage);
    expect(readOnboardingDraft(user, storage)).toBeNull();
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();

    const store = read("lib/store.tsx");
    const quiz = read("components/onboarding/Onboarding.tsx");
    expect(store).toContain("completeQuiz:");
    expect(store).toContain("if (synced && !demoSession.current && !filming.current) clearOnboardingDraft();");
    expect(quiz).toContain("const synced = await commitOnboarding();");
    expect(quiz).toContain('if (synced !== "ok") return toast(failureText("offline"));');
    expect(quiz).toContain('router.replace("/agree?next=/onboarding")');
  });

  it("sends a finished-plan account to /today after one agree, and pulls the saved plan", async () => {
    expect((await signup(post("/api/auth/signup", { ...AGREED, email: "plan-gate@example.com", password: "long enough" }))).status).toBe(200);
    const { user } = await json<{ user: string }>(await access(get("/api/access")));
    const planned = applyLocalQuiz(emptyState(), {
      units: "imperial", sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70,
      activityLevel: "light", dietPreference: "everything", mealsPerDay: 3,
    }, "2027-01-12", false);
    if (typeof planned === "string") throw new Error("quiz");
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries({ ...planned, access: "paid" }) }))).status).toBe(200);
    await supabase.pg.exec("delete from public.consent_events");
    const { forgetConsent } = await import("@/lib/server/consent");
    forgetConsent(user);

    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    const consentRows = await supabase.pg.query("select id from public.consent_events");
    expect(consentRows.rows).toHaveLength(1);
    expect((await json<{ consented: boolean }>(await access(get("/api/access")))).consented).toBe(true);

    const pulled = await json<{ entries: Record<string, unknown> }>(await sync(post("/api/sync", { user, since: 0, changes: {} })));
    expect(pulled.entries.core).toBeTruthy();
    expect(agreeDestination({ hasPlan: true, next: null })).toBe("/today");
    expect(read("components/account/AgreeForm.tsx")).toContain("markConsented()");
    expect(read("components/account/AgreeForm.tsx")).toContain("await refreshAccount()");
    expect(read("components/account/AgreeForm.tsx")).toContain("navigated.current");
    expect(read("lib/store.tsx")).toContain("mark.current = previousMark");
  });

  it("restores a no-plan draft on /onboarding after agree, then one finish sync clears it", async () => {
    const storage = memoryStorage();
    await google(get("/api/auth/google"));
    const code = await supabase.google("draft-resume@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const { user } = await json<{ user: string }>(await access(get("/api/access")));
    saveOnboardingDraft({ owner: user, step: 5, answers: ANSWERS }, storage);
    expect(agreeDestination({ hasPlan: false, next: "/today" })).toBe("/onboarding");
    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    expect(readOnboardingDraft(user, storage)?.step).toBe(5);

    const planned = applyLocalQuiz(emptyState(), {
      units: "imperial", sex: "female", age: 35, heightCm: 165, startWeightKg: 81.6, goalWeightKg: 70.3,
      activityLevel: "light", dietPreference: "everything", mealsPerDay: 3,
    }, "2027-01-12", false);
    if (typeof planned === "string") throw new Error("quiz");
    expect(hasCompletedQuiz({ ...planned, access: "paid" })).toBe(true);

    let syncs = 0;
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
      if (String(url).includes("sync_my_data")) syncs += 1;
      return realFetch(url, init);
    }));
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries({ ...planned, access: "paid" }) }))).status).toBe(200);
    expect(syncs).toBe(1);
    clearOnboardingDraft(storage);
    expect(storage.data[ONBOARDING_DRAFT_KEY]).toBeUndefined();
  });
});

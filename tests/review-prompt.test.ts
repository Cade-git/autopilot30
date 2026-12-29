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

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as reviews } from "@/app/api/reviews/route";
import { POST as sync } from "@/app/api/sync/route";
import { STORAGE_KEY } from "@/lib/config";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { clipReviewComment, isReviewComment, parseReviewSubmission, REVIEW_COMMENT_MAX } from "@/lib/review/comment";
import {
  REVIEW_PROMPT_RETRY_MS,
  reviewAppDay,
  shouldShowReviewPrompt,
  type ReviewPromptContext,
} from "@/lib/review/prompt";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { isAppState, isEntry } from "@/lib/storage/validate";
import { changesForSync, fromEntries, toEntries } from "@/lib/sync";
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

const post = (pathName: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${pathName}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = (pathName: string) => new Request(`http://site.test${pathName}`);
const json = async <T,>(res: Response) => (await res.json()) as T;
const who = async () => json<{ paid: boolean; user: string | null }>(await access(get("/api/access")));
const join = async (email = "review@example.com") => (await signup(post("/api/auth/signup", { ...AGREED, email, password: PASSWORD }))).status;
const tokenOf = () => {
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token;
};

function ready(overrides: Partial<ReviewPromptContext> = {}): ReviewPromptContext {
  return {
    appDay: 3,
    signedIn: true,
    pathname: "/today",
    demo: false,
    filming: false,
    onboarding: false,
    workoutActive: false,
    reviewPromptShownAt: null,
    reviewPromptDismissCount: 0,
    reviewPromptLastDismissedAt: null,
    reviewSubmittedAt: null,
    ...overrides,
  };
}

function quizState(): AppState {
  const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false);
  if (typeof planned === "string") throw new Error("quiz");
  return planned;
}

describe("review prompt eligibility", () => {
  const now = new Date("2027-01-12T15:00:00.000Z");

  it("stays hidden on day 1 and day 2, then shows on day 3", () => {
    expect(shouldShowReviewPrompt(ready({ appDay: 1 }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ appDay: 2 }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ appDay: 3 }), now)).toBe(true);
    expect(shouldShowReviewPrompt(ready({ appDay: 8 }), now)).toBe(true);
  });

  it("never shows on demo, onboarding, filming, landing, sign-in, or during a guided workout", () => {
    expect(shouldShowReviewPrompt(ready({ demo: true }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ pathname: "/demo" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ onboarding: true, pathname: "/onboarding" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ pathname: "/onboarding/plan" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ filming: true, pathname: "/film" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ pathname: "/" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ pathname: "/signin" }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ workoutActive: true }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ signedIn: false }), now)).toBe(false);
    expect(shouldShowReviewPrompt(ready({ pathname: "/meals" }), now)).toBe(true);
  });

  it("waits 5 days after Not now, shows once more, then never after a second dismissal", () => {
    const dismissedAt = "2027-01-12T15:00:00.000Z";
    const afterFirst = ready({
      reviewPromptDismissCount: 1,
      reviewPromptLastDismissedAt: dismissedAt,
      reviewPromptShownAt: dismissedAt,
    });
    expect(shouldShowReviewPrompt(afterFirst, now)).toBe(false);
    expect(shouldShowReviewPrompt(afterFirst, new Date(Date.parse(dismissedAt) + REVIEW_PROMPT_RETRY_MS - 1))).toBe(false);
    expect(shouldShowReviewPrompt(afterFirst, new Date(Date.parse(dismissedAt) + REVIEW_PROMPT_RETRY_MS))).toBe(true);

    const afterSecond = ready({
      reviewPromptDismissCount: 2,
      reviewPromptLastDismissedAt: "2027-01-18T15:00:00.000Z",
    });
    expect(shouldShowReviewPrompt(afterSecond, new Date("2027-02-01T15:00:00.000Z"))).toBe(false);
  });

  it("never shows again after a submit", () => {
    expect(shouldShowReviewPrompt(ready({ reviewSubmittedAt: "2027-01-12T16:00:00.000Z" }), now)).toBe(false);
    expect(
      shouldShowReviewPrompt(
        ready({
          reviewSubmittedAt: "2027-01-12T16:00:00.000Z",
          reviewPromptDismissCount: 1,
          reviewPromptLastDismissedAt: "2027-01-01T16:00:00.000Z",
        }),
        new Date("2027-02-01T16:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("reads app day from the stored plan start date", () => {
    const state = quizState();
    expect(reviewAppDay(state, TODAY)).toBe(1);
    expect(reviewAppDay({ ...state, cycleStartDate: "2027-01-10", profile: { ...state.profile!, startDate: "2027-01-10" } }, TODAY)).toBe(3);
  });
});

describe("review comment length", () => {
  it("allows 500 characters and rejects 501", () => {
    const ok = "a".repeat(REVIEW_COMMENT_MAX);
    const tooLong = "a".repeat(REVIEW_COMMENT_MAX + 1);
    expect(isReviewComment(ok)).toBe(true);
    expect(isReviewComment(tooLong)).toBe(false);
    expect(clipReviewComment(tooLong)).toHaveLength(REVIEW_COMMENT_MAX);
    expect(parseReviewSubmission({ rating: 5, comment: ok, canFeature: false })).toMatchObject({ rating: 5, comment: ok });
    expect(parseReviewSubmission({ rating: 5, comment: tooLong, canFeature: false })).toBeNull();
    expect(parseReviewSubmission({ rating: 0, comment: "", canFeature: false })).toBeNull();
    expect(read("components/review/ReviewPrompt.tsx")).toContain("maxLength={REVIEW_COMMENT_MAX}");
    expect(read("components/review/ReviewPrompt.tsx")).toContain("{comment.length}/{REVIEW_COMMENT_MAX}");
    expect(read("components/review/ReviewPrompt.tsx")).toContain("reviewDaysCopy");
  });
});

describe("review prompt sync guard", () => {
  it("hydrates older saves and keeps a blank device from uploading default prompt state", () => {
    const older = { ...emptyState() } as AppState;
    delete (older as { reviewPromptShownAt?: unknown }).reviewPromptShownAt;
    delete (older as { reviewPromptDismissCount?: unknown }).reviewPromptDismissCount;
    const hydrated = hydrateState(older);
    expect(hydrated.reviewPromptShownAt).toBeNull();
    expect(hydrated.reviewPromptDismissCount).toBe(0);
    expect(isAppState(hydrated)).toBe(true);

    const blank = { ...emptyState(), access: "paid" as const };
    expect(toEntries(blank).reviewPromptDismissCount).toBe(0);
    expect(changesForSync({}, blank, 0, true)).toEqual({});
    expect(read("lib/sync.ts")).toContain("must pull first");
    expect(STORAGE_KEY).toBe("autopilot30:v1");
  });

  it("round-trips prompt fields through toEntries and fromEntries", () => {
    const state = {
      ...quizState(),
      access: "paid" as const,
      reviewPromptShownAt: "2027-01-12T15:00:00.000Z",
      reviewPromptDismissCount: 1,
      reviewPromptLastDismissedAt: "2027-01-12T15:05:00.000Z",
      reviewSubmittedAt: null,
    };
    const entries = toEntries(state);
    expect(entries.reviewPromptDismissCount).toBe(1);
    expect(isEntry("reviewPromptDismissCount", 1)).toBe(true);
    expect(isEntry("reviewSubmittedAt", "2027-01-12T16:00:00.000Z")).toBe(true);
    expect(isEntry("reviewPromptShownAt", "not-a-date")).toBe(false);
    const restored = fromEntries(entries, emptyState());
    expect(restored.reviewPromptShownAt).toBe("2027-01-12T15:00:00.000Z");
    expect(restored.reviewPromptLastDismissedAt).toBe("2027-01-12T15:05:00.000Z");
    expect(restored.reviewPromptDismissCount).toBe(1);
  });
});

describe("review prompt backend", () => {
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

  it("ships the additive migration and stores prompt state plus a signed-in review", async () => {
    const sql = read("supabase/migrations/007_app_reviews.sql");
    expect(sql).toContain("create table if not exists public.app_reviews");
    expect(sql).toContain("rating smallint not null check (rating between 1 and 5)");
    expect(sql).toContain("char_length(comment) <= 500");
    expect(sql).toContain("review_prompt_dismiss_count");
    expect(sql).toContain("own reviews insert");
    expect(sql).toContain("security invoker set search_path = ''");
    expect(sql).not.toContain("asServer");

    expect(await join()).toBe(200);
    const { user } = await who();
    const state = {
      ...quizState(),
      access: "paid" as const,
      reviewPromptShownAt: "2027-01-12T15:00:00.000Z",
      reviewPromptDismissCount: 1,
      reviewPromptLastDismissedAt: "2027-01-12T15:05:00.000Z",
    };
    expect((await sync(post("/api/sync", { user, since: 0, changes: toEntries(state) }))).status).toBe(200);

    const pulled = await json<{ rev: number; entries: Record<string, unknown> }>(
      await sync(post("/api/sync", { user, since: 0, changes: {} })),
    );
    expect(pulled.entries.reviewPromptDismissCount).toBe(1);
    expect(pulled.entries.reviewPromptShownAt).toBe("2027-01-12T15:00:00.000Z");
    expect(pulled.entries.reviewPromptLastDismissedAt).toBe("2027-01-12T15:05:00.000Z");

    const blank = { ...emptyState(), access: "paid" as const };
    const guarded = await json<{ rev: number; entries: { reviewPromptDismissCount?: number } }>(
      await sync(post("/api/sync", { user, since: 0, changes: changesForSync({}, blank, 0, true) })),
    );
    expect(guarded.entries.reviewPromptDismissCount).toBe(1);

    expect((await reviews(post("/api/reviews", { rating: 5, comment: "a".repeat(501), canFeature: false, appDay: 3 }))).status).toBe(400);
    const token = tokenOf();
    await supabase.as(token, "insert into public.app_reviews (rating, comment, can_feature, app_day) values ($1, $2, $3, $4)", [
      4,
      "Meals are easy.",
      true,
      3,
    ]);
    const mine = await supabase.as<{ rating: number; comment: string; can_feature: boolean }>(
      token,
      "select rating, comment, can_feature from public.app_reviews",
    );
    expect(mine).toEqual([{ rating: 4, comment: "Meals are easy.", can_feature: true }]);
    await expect(
      supabase.as(token, "update public.app_reviews set rating = 1"),
    ).rejects.toThrow();
  });
});

import { cycleDayNumber } from "../cycle";
import { isDemo, isFilming } from "../demo";
import type { AppState } from "../types";

export const REVIEW_PROMPT_MIN_DAY = 3;
export const REVIEW_PROMPT_RETRY_MS = 5 * 24 * 60 * 60 * 1000;
export const REVIEW_MAIN_TABS = ["/today", "/meals", "/groceries", "/progress"] as const;

const MAIN_TABS = new Set<string>(REVIEW_MAIN_TABS);

export interface ReviewPromptFields {
  reviewPromptShownAt: string | null;
  reviewPromptDismissCount: number;
  reviewPromptLastDismissedAt: string | null;
  reviewSubmittedAt: string | null;
}

export interface ReviewPromptContext extends ReviewPromptFields {
  appDay: number;
  signedIn: boolean;
  pathname: string;
  demo: boolean;
  filming: boolean;
  onboarding: boolean;
  workoutActive: boolean;
  finishSetup?: boolean;
}

const isIso = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;

export function normalizeReviewTimestamp(value: unknown): string | null {
  return isIso(value) ? value : null;
}

export function normalizeReviewDismissCount(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0;
}

export function reviewPromptFieldsOf(state: Partial<ReviewPromptFields> | null | undefined): ReviewPromptFields {
  return {
    reviewPromptShownAt: normalizeReviewTimestamp(state?.reviewPromptShownAt),
    reviewPromptDismissCount: normalizeReviewDismissCount(state?.reviewPromptDismissCount),
    reviewPromptLastDismissedAt: normalizeReviewTimestamp(state?.reviewPromptLastDismissedAt),
    reviewSubmittedAt: normalizeReviewTimestamp(state?.reviewSubmittedAt),
  };
}

/** App day from the plan start already stored on the profile / cycle. */
export function reviewAppDay(state: Pick<AppState, "cycleStartDate" | "profile">, today: string): number {
  return cycleDayNumber(state, today);
}

/** Prompt line under the title. Day 0 is the pre-plan / unknown count. */
export function reviewDaysCopy(appDay: number | null | undefined): string {
  if (appDay === 0) return "You're just getting started. A quick rating helps us make your plan better.";
  if (typeof appDay === "number" && Number.isFinite(appDay) && appDay >= 1) {
    const unit = appDay === 1 ? "day" : "days";
    return `You're ${appDay} ${unit} in. A quick rating helps us make your plan better.`;
  }
  return "You're a few days in. A quick rating helps us make your plan better.";
}

export function isReviewBlockedPath(pathname: string): boolean {
  if (!pathname) return true;
  if (pathname === "/" || pathname === "/signin" || pathname === "/login" || pathname === "/film") return true;
  if (pathname === "/demo" || pathname.startsWith("/demo/")) return true;
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) return true;
  if (pathname === "/onboarding/finish") return true;
  return !MAIN_TABS.has(pathname);
}

function blockedSurface(state: ReviewPromptContext): boolean {
  if (!state.signedIn) return true;
  if (state.demo || state.filming || state.onboarding || state.workoutActive || state.finishSetup) return true;
  return isReviewBlockedPath(state.pathname);
}

/**
 * Whether the in-app review prompt should open.
 * Day 1–2: no. Day 3+: yes, unless a blocked surface is showing.
 * After Not now: wait 5 days, then once more. After a second dismissal or a submit: never.
 */
export function shouldShowReviewPrompt(state: ReviewPromptContext, now: Date | string | number): boolean {
  if (blockedSurface(state)) return false;
  if (state.appDay < REVIEW_PROMPT_MIN_DAY) return false;
  if (state.reviewSubmittedAt) return false;
  const dismissals = normalizeReviewDismissCount(state.reviewPromptDismissCount);
  if (dismissals >= 2) return false;
  if (dismissals === 0) return true;
  const last = normalizeReviewTimestamp(state.reviewPromptLastDismissedAt);
  if (!last) return false;
  const at = now instanceof Date ? now.getTime() : typeof now === "number" ? now : Date.parse(now);
  if (Number.isNaN(at)) return false;
  return at - Date.parse(last) >= REVIEW_PROMPT_RETRY_MS;
}

export function reviewContextFromApp(input: {
  state: AppState | null;
  today: string;
  signedIn: boolean;
  pathname: string;
  demoSession: boolean;
  filmingSession: boolean;
  workoutActive: boolean;
}): ReviewPromptContext | null {
  const { state, today } = input;
  if (!state?.profile) return null;
  const fields = reviewPromptFieldsOf(state);
  const onboarding = input.pathname === "/onboarding" || input.pathname.startsWith("/onboarding/");
  return {
    ...fields,
    appDay: reviewAppDay(state, today),
    signedIn: input.signedIn,
    pathname: input.pathname,
    demo: input.demoSession || isDemo(state) || state.access === "demo",
    filming: input.filmingSession || isFilming(state),
    onboarding,
    workoutActive: input.workoutActive,
  };
}

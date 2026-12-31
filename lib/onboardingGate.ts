import { STORAGE_KEY } from "./config";
import { isDemo, isFilming } from "./demo";
import { emptyState } from "./state";
import { hydrateState } from "./stateHydrate";
import { missingRequiredQuizFields } from "./profile/required";
import { isAppState } from "./storage/validate";
import type { AppState } from "./types";

/** Demo quiz profiles use this prefix so they are never treated as a real account plan. */
export const DEMO_QUIZ_PROFILE_PREFIX = "demo-user-";

export const isDemoQuizProfile = (s: AppState | null) =>
  typeof s?.profile?.id === "string" && s.profile.id.startsWith(DEMO_QUIZ_PROFILE_PREFIX);

/** Sample, filming, or `/demo` quiz data — never a real user's completed onboarding. */
export function isPlaceholderProfile(s: AppState | null): boolean {
  return isDemo(s) || isFilming(s) || isDemoQuizProfile(s);
}

/** A real quiz plan: profile, targets, and 30 days, and not demo/filming placeholder data. */
export function hasCompletedQuiz(s: AppState | null): s is AppState & { profile: NonNullable<AppState["profile"]>; targets: NonNullable<AppState["targets"]> } {
  return !!s?.profile && !!s.targets && s.plan.length > 0 && !isPlaceholderProfile(s) && missingRequiredQuizFields(s.profile).length === 0;
}

/** Saved plan whose quiz columns are still empty. The finish-setup gate recovers these. */
export function hasIncompleteQuizPlan(s: AppState | null): boolean {
  return !!s?.profile && !!s.targets && s.plan.length > 0 && !isPlaceholderProfile(s) && missingRequiredQuizFields(s.profile).length > 0;
}

/** Reads the real-account copy on this device. Demo storage is a different key and is ignored. */
export function readPendingQuiz(storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage): AppState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { sync, ...state } = JSON.parse(raw) as { sync?: { user?: unknown } | null };
    // A copy that is already tied to an account is that account's, not a quiz waiting for whoever signs in next.
    if (typeof sync?.user === "string" && sync.user) return null;
    if (!isAppState(state)) return null;
    const hydrated = hydrateState({ ...emptyState(), ...state });
    return hasCompletedQuiz(hydrated) ? hydrated : null;
  } catch {
    return null;
  }
}

/** True when this device holds a real completed quiz that still needs to be saved to the account. */
export function hasPendingQuiz(...args: Parameters<typeof readPendingQuiz>): boolean {
  return readPendingQuiz(...args) !== null;
}

/**
 * Where a signed-in person should go after `/signin` or `/auth/callback`.
 * A real pending quiz on this device counts: it is synced, then Today opens.
 * Demo / filming placeholder data is ignored by `readPendingQuiz`.
 */
export function signedInDestination(hasAccountPlan: boolean, pendingQuiz = false): "/today" | "/onboarding" {
  return hasAccountPlan || pendingQuiz ? "/today" : "/onboarding";
}

/** Day-1 preview CTA. A signed-in person never gets a create-account link. */
export function planPreviewCta(signedIn: boolean, paywallEnabled: boolean): {
  label: "Start My Plan" | "Create Free Account" | "Continue";
  action: "sync-today" | "signup" | "paywall";
} {
  if (signedIn && !paywallEnabled) return { label: "Start My Plan", action: "sync-today" };
  if (paywallEnabled) return { label: "Continue", action: "paywall" };
  return { label: "Create Free Account", action: "signup" };
}

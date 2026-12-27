import { isDemo, isFilming } from "../demo";
import { isPlaceholderProfile } from "../onboardingGate";
import type { AppState } from "../types";
import { missingRequiredQuizFields, type RequiredQuizField } from "./required";

export const FINISH_SETUP_PATH = "/onboarding/finish";
export const FINISH_SETUP_SESSION_KEY = "easylean:finishSetupThisOpen";

export interface FinishSetupContext {
  signedIn: boolean;
  demo: boolean;
  filming: boolean;
  pathname: string;
  onboarding: boolean;
}

/** True when this device holds a real saved plan, even if quiz columns are still empty. */
export function hasSavedPlan(state: AppState | null): boolean {
  return !!state?.profile && !!state.targets && state.plan.length > 0 && !isPlaceholderProfile(state);
}

export function missingFieldsForState(state: AppState | null): RequiredQuizField[] {
  if (!state?.profile) return [];
  return missingRequiredQuizFields(state.profile);
}

/**
 * Signed-in people with a saved plan and any missing required quiz answer see the
 * short finish-setup flow. Demo, filming, and an in-progress first quiz stay out.
 */
export function shouldShowFinishSetup(state: AppState | null, ctx: FinishSetupContext): boolean {
  if (!ctx.signedIn) return false;
  if (ctx.demo || ctx.filming) return false;
  if (state && (isDemo(state) || isFilming(state) || isPlaceholderProfile(state))) return false;
  if (ctx.onboarding && ctx.pathname !== FINISH_SETUP_PATH) return false;
  if (!hasSavedPlan(state)) return false;
  return missingRequiredQuizFields(state!.profile).length > 0;
}

export function markFinishSetupThisOpen(storage: Pick<Storage, "setItem"> | null = typeof window === "undefined" ? null : window.sessionStorage): void {
  try {
    storage?.setItem(FINISH_SETUP_SESSION_KEY, "1");
  } catch {
    // Private mode: the review prompt still checks the live gate.
  }
}

export function finishSetupShownThisOpen(storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.sessionStorage): boolean {
  try {
    return storage?.getItem(FINISH_SETUP_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearFinishSetupThisOpen(storage: Pick<Storage, "removeItem"> | null = typeof window === "undefined" ? null : window.sessionStorage): void {
  try {
    storage?.removeItem(FINISH_SETUP_SESSION_KEY);
  } catch {
    // Ignore blocked session storage.
  }
}

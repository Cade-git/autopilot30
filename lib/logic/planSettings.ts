import { effectivePace, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import type { AppState, UserProfile } from "@/lib/types";

/** What "Save plan" in Settings can send. */
export type PlanSettingsPatch = Partial<
  Pick<UserProfile, "startWeightKg" | "goalWeightKg" | "pace" | "mealsPerDay" | "dietPreference" | "quickMeals" | "dailyStepTarget" | "activityLevel">
>;

/** Weights travel through a text field and back, so the same weight can differ by a rounding hair. */
const sameWeight = (a: number, b: number) => Math.abs(a - b) < 0.001;

const clampSteps = (steps: number) => Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(steps)));

/**
 * What a save has to do.
 * "none": every value is what is already saved.
 * "steps": only the step goal moved, which no meal depends on.
 * "plan": something that decides calories or meals moved, so the coming meals are rebuilt.
 */
export function planSettingsChange(profile: UserProfile, shownStepTarget: number, patch: PlanSettingsPatch): "none" | "steps" | "plan" {
  const next = { ...profile, ...patch };
  const planMoved =
    !sameWeight(next.startWeightKg, profile.startWeightKg) ||
    !sameWeight(next.goalWeightKg, profile.goalWeightKg) ||
    next.activityLevel !== profile.activityLevel ||
    next.mealsPerDay !== profile.mealsPerDay ||
    next.dietPreference !== profile.dietPreference ||
    !!next.quickMeals !== !!profile.quickMeals ||
    effectivePace(next) !== effectivePace(profile);
  if (planMoved) return "plan";
  if (patch.dailyStepTarget === undefined) return "none";
  return clampSteps(patch.dailyStepTarget) === (profile.dailyStepTarget ?? shownStepTarget) ? "none" : "steps";
}

/** A new step goal and nothing else: the meals, the grocery ticks and everything logged stay exactly as they are. */
export function withStepGoal(state: AppState, dailyStepTarget: number): AppState {
  if (!state.profile) return state;
  const stepTarget = clampSteps(dailyStepTarget);
  return {
    ...state,
    profile: { ...state.profile, dailyStepTarget: stepTarget },
    targets: state.targets ? { ...state.targets, stepTarget } : state.targets,
  };
}

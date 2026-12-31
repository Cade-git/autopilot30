import { calcTargets, effectivePace, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import type { AppState, Targets, UserProfile } from "@/lib/types";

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

/**
 * The targets after a plan was rebuilt. A check-in or a new month may have moved them from what the formula says. That
 * stays, unless the change itself gives the formula another answer. The step goal is always the new one.
 */
export function targetsAfter(before: UserProfile, after: UserProfile, current: Targets | null, made: Targets): Targets {
  if (!current) return made;
  const formula = (profile: UserProfile) => JSON.stringify({ ...calcTargets(profile), stepTarget: 0 });
  return formula(before) === formula(after) ? { ...current, stepTarget: made.stepTarget } : made;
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

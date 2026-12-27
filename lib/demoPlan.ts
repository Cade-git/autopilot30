import { planIdFor } from "./allergyGuard";
import { calcTargets, isHealthyPlan } from "./calc";
import { todayKey } from "./dates";
import { checkKey, weekIndexFor } from "./groceries";
import { fitOf, type Personal } from "./logic/personal";
import type { CustomRecipe } from "./logic/customRecipes";
import { normalizeWorkoutMode, type WorkoutMode } from "./logic/workouts";
import { keepLivedDays } from "./livedPlan";
import { generatePlan, mealsForPlan, setCustomMeals } from "./plan";
import { raiseProtein } from "./protein";
import { emptyState } from "./state";
import type { AppState, DailyPlan, Targets, UserProfile } from "./types";
import { restartWeek } from "./weekly";

export type DemoQuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-${Date.now()}`);

export interface PlanBuildPrefs {
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
  customRecipes?: readonly CustomRecipe[];
  workoutMode?: WorkoutMode;
  /** Allergies, usual steps, cooking time, budget, snack and tastes. */
  personal?: Personal;
}

/** False when nothing is safe to eat on some day, which only a long list of allergies can do. */
export const isUsablePlan = (plan: readonly DailyPlan[]) => plan.every((d) => d.meals.length > 0);

/** Why a plan can't be made. */
export type PlanProblem = "unhealthy" | "no_meals";

/** After calories were set by a rebuild, the weekly check waits a full week again. */
const afterRebuild = (personal: Personal, before: Targets | null, after: Targets, today: string): Personal =>
  before && before.calorieTarget !== after.calorieTarget ? restartWeek(personal, today) : personal;

/** Same targets and meals the paid `/api/plan` route would build, without an account. */
export function buildPersonalizedPlan(profile: UserProfile, prefs: PlanBuildPrefs = {}) {
  const favoriteMealIds = prefs.favoriteMealIds ?? [];
  const foodDislikes = prefs.foodDislikes ?? [];
  const foodLikes = prefs.foodLikes ?? [];
  const customRecipes = prefs.customRecipes ?? [];
  const fit = fitOf(prefs.personal);
  setCustomMeals(customRecipes);
  const targets = calcTargets({ ...profile, usualSteps: prefs.personal?.usualSteps?.band });
  const plan = raiseProtein(
    generatePlan(profile, mealsForPlan(customRecipes), favoriteMealIds, { favoriteMealIds, foodDislikes, foodLikes, fit }),
    profile,
    targets,
    favoriteMealIds,
    foodDislikes,
    foodLikes,
    customRecipes,
    fit,
  );
  return { targets, plan };
}

function prefsOf(state: AppState, extra?: PlanBuildPrefs): PlanBuildPrefs {
  return {
    favoriteMealIds: extra?.favoriteMealIds ?? state.favoriteMealIds,
    foodDislikes: extra?.foodDislikes ?? state.foodDislikes,
    foodLikes: extra?.foodLikes ?? state.foodLikes,
    customRecipes: extra?.customRecipes ?? state.customRecipes,
    workoutMode: extra?.workoutMode ?? state.workoutMode,
    personal: extra?.personal ?? state.personal,
  };
}

/** Turns quiz answers into a Day-1 plan on this device, without calling the paid plan API. */
export function applyLocalQuiz(
  state: AppState,
  answers: DemoQuizAnswers,
  today: string,
  edit = false,
  profileId = `user-${Date.now()}`,
  prefs?: PlanBuildPrefs,
): AppState | PlanProblem {
  const keep = edit ? state.profile : null;
  const profile: UserProfile = {
    ...answers,
    id: keep?.id ?? profileId,
    startDate: keep?.startDate ?? today,
    createdAt: keep?.createdAt ?? new Date().toISOString(),
  };
  if (!isHealthyPlan(profile)) return "unhealthy";
  const nextPrefs = prefsOf(state, prefs);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!isUsablePlan(plan)) return "no_meals";
  const unlocked = !!keep && state.access === "paid";
  return {
    ...emptyState(),
    access: unlocked || state.access === "paid" ? "paid" : state.access === "demo" ? "demo" : "none",
    planId: newPlanId(),
    profile,
    targets,
    plan: keep ? keepLivedDays(state.plan, plan, today) : plan,
    logs: keep ? state.logs : {},
    groceryChecks: keep ? state.groceryChecks : {},
    adjustments: keep ? carryAdjustments(state, targets) : [],
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? [])],
    foodDislikes: [...(nextPrefs.foodDislikes ?? [])],
    foodLikes: [...(nextPrefs.foodLikes ?? [])],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
    personal: afterRebuild(nextPrefs.personal ?? state.personal, state.targets, targets, today),
    cycleNumber: keep ? (state.cycleNumber ?? 1) : 1,
    cycleStartDate: keep ? (state.cycleStartDate || profile.startDate) : profile.startDate,
    workoutMode: nextPrefs.workoutMode ? normalizeWorkoutMode(nextPrefs.workoutMode) : keep ? state.workoutMode : "home",
    workoutLogs: keep ? state.workoutLogs : [],
    waterTargetOz: keep ? state.waterTargetOz : null,
    waterUnit: keep ? state.waterUnit : "oz",
    reviewPromptShownAt: keep ? state.reviewPromptShownAt : null,
    reviewPromptDismissCount: keep ? state.reviewPromptDismissCount : 0,
    reviewPromptLastDismissedAt: keep ? state.reviewPromptLastDismissedAt : null,
    reviewSubmittedAt: keep ? state.reviewSubmittedAt : null,
    settings: state.settings,
  };
}

/**
 * Fill missing quiz answers on an existing plan. Rebuilds meals from the completed
 * profile and keeps every logged field: weights, check-ins, meal logs, water,
 * workouts, review-prompt state, cycle dates, favorites, and grocery checks.
 */
export function applyFinishSetup(
  state: AppState,
  profile: UserProfile,
  today: string,
  prefs?: PlanBuildPrefs,
): AppState | PlanProblem {
  if (!isHealthyPlan(profile)) return "unhealthy";
  const nextPrefs = prefsOf(state, prefs);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!isUsablePlan(plan)) return "no_meals";
  const rebuilt = state.plan.length === plan.length ? keepLivedDays(state.plan, plan, today) : plan;
  return {
    ...state,
    profile,
    targets,
    plan: rebuilt,
    planId: planIdFor(state, rebuilt),
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
    workoutMode: nextPrefs.workoutMode ? normalizeWorkoutMode(nextPrefs.workoutMode) : state.workoutMode,
    cycleNumber: state.cycleNumber ?? 1,
    cycleStartDate: state.cycleStartDate || profile.startDate,
  };
}

/** Turns quiz answers into a Day-1 plan that stays locked until the demo paywall is skipped. */
export function applyDemoQuiz(
  state: AppState,
  answers: DemoQuizAnswers,
  today: string,
  edit = false,
  prefs?: PlanBuildPrefs,
): AppState | PlanProblem {
  return applyLocalQuiz(state, answers, today, edit, `demo-user-${Date.now()}`, prefs);
}

/** Bypass Stripe in demo mode without replacing the quiz-generated plan. */
export function enterDemoApp(state: AppState): AppState {
  if (!state.profile || !state.targets || state.plan.length === 0) return state;
  return { ...state, access: "paid" };
}

export function restartDemoPlan(state: AppState, today: string): AppState | null {
  if (!state.profile || !state.targets) return null;
  const profile = { ...state.profile, startDate: today };
  const { targets, plan } = buildPersonalizedPlan(profile, prefsOf(state));
  if (!isUsablePlan(plan)) return null;
  return { ...state, planId: newPlanId(), profile, targets, plan, groceryChecks: {}, adjustments: [], cycleNumber: 1, cycleStartDate: today };
}

/** Recalculate targets and rebuild today + upcoming days, keeping meals already lived. */
export function rebuildUpcomingPlan(state: AppState, today: string, profile: UserProfile, prefs?: PlanBuildPrefs): AppState | PlanProblem {
  if (!isHealthyPlan(profile)) return "unhealthy";
  const nextPrefs = prefsOf(state, prefs);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!isUsablePlan(plan)) return "no_meals";
  return withRebuiltPlan({ ...state, ...savedPrefs(state, nextPrefs) }, profile, targets, plan, today);
}

const savedPrefs = (state: AppState, prefs: PlanBuildPrefs) => ({
  favoriteMealIds: [...(prefs.favoriteMealIds ?? state.favoriteMealIds)],
  foodDislikes: [...(prefs.foodDislikes ?? state.foodDislikes)],
  foodLikes: [...(prefs.foodLikes ?? state.foodLikes)],
  customRecipes: [...(prefs.customRecipes ?? state.customRecipes ?? [])],
  personal: prefs.personal ?? state.personal,
});

const BODY = ["sex", "age", "heightCm", "startWeightKg", "goalWeightKg", "activityLevel", "pace"] as const;

/** Approved changes still hold unless calories were set anew. A new step goal replaces the one saved with them. */
export function carryAdjustments(state: Pick<AppState, "adjustments" | "targets">, targets: Targets): AppState["adjustments"] {
  if (state.targets?.calorieTarget !== targets.calorieTarget) return [];
  if (state.targets.stepTarget === targets.stepTarget) return state.adjustments;
  return state.adjustments.map((a) => ({ ...a, stepTarget: targets.stepTarget }));
}

/**
 * Puts newly made meals and targets into the state. Days already lived and meals already eaten stay. A change that
 * is only about food keeps the calories the person has worked their way to.
 */
export function withRebuiltPlan(state: AppState, profile: UserProfile, fresh: Targets, made: DailyPlan[], today: string): AppState {
  const plan = keepLivedDays(state.plan, made, today);
  const sameBody = !!state.targets && BODY.every((k) => state.profile?.[k] === profile[k]);
  const targets = sameBody ? { ...state.targets!, stepTarget: fresh.stepTarget } : fresh;
  return {
    ...state,
    planId: planIdFor(state, plan),
    profile,
    targets,
    plan,
    groceryChecks: {},
    adjustments: carryAdjustments(state, targets),
    personal: afterRebuild(state.personal, state.targets, targets, today),
  };
}

/**
 * Lets what somebody taps show in the weeks they have not shopped for yet. This week, any week with checked
 * groceries, and meals they picked themselves stay put.
 */
export function refreshLaterWeeks(state: AppState, today: string): AppState {
  const now = state.plan.find((d) => d.date === today);
  if (!state.profile || !state.targets || !now) return state;
  const shopped = (week: number) => Object.entries(state.groceryChecks).some(([key, on]) => on && key.startsWith(checkKey(week, "")));
  const open = (d: DailyPlan) => weekIndexFor(d.dayNumber) > weekIndexFor(now.dayNumber) && !shopped(weekIndexFor(d.dayNumber));
  if (!state.plan.some(open)) return state;
  const { plan } = buildPersonalizedPlan(state.profile, prefsOf(state));
  if (!isUsablePlan(plan)) return state;
  const next = state.plan.map((old, i) => {
    if (!open(old) || !plan[i]) return old;
    const kept = old.meals.filter((m) => m.swapCount > 0 || m.eaten);
    const meals = plan[i].meals.map((m) => kept.find((k) => k.slot === m.slot) ?? m);
    // A kept meal may also be the new pick for another slot that day.
    return new Set(meals.map((m) => m.mealId)).size === meals.length ? { ...old, meals } : old;
  });
  return { ...state, plan: next, planId: planIdFor(state, next) };
}

/** Re-weight tomorrow onward after a heart tap. Today and logged days stay exactly as they are. */
export function rebuildFuturePlan(state: AppState, today: string, prefs?: PlanBuildPrefs): AppState {
  if (!state.profile || !state.targets || !state.plan.length) {
    return {
      ...state,
      favoriteMealIds: [...(prefs?.favoriteMealIds ?? state.favoriteMealIds)],
    };
  }
  const nextPrefs = prefsOf(state, prefs);
  const { plan } = buildPersonalizedPlan(state.profile, nextPrefs);
  if (!isUsablePlan(plan)) return { ...state, ...savedPrefs(state, nextPrefs) };
  const rebuilt = plan.map((d, i) => (d.date <= today ? state.plan[i] ?? d : d));
  return {
    ...state,
    planId: planIdFor(state, rebuilt),
    plan: rebuilt,
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
  };
}

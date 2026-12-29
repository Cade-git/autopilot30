import { calcTargets, isHealthyPlan } from "./calc";
import type { CustomRecipe } from "./logic/customRecipes";
import { normalizeWorkoutMode, type WorkoutMode } from "./logic/workouts";
import { keepLivedDays } from "./livedPlan";
import { generatePlan, mealsForPlan, setCustomMeals } from "./plan";
import { raiseProtein } from "./protein";
import { emptyState } from "./state";
import type { AppState, UserProfile } from "./types";

export type DemoQuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-${Date.now()}`);

/** Why no plan was made. needs_likes: the dislikes leave nothing to eat. */
export type PlanProblem = "unhealthy" | "needs_likes";

export interface PlanBuildPrefs {
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
  customRecipes?: readonly CustomRecipe[];
  workoutMode?: WorkoutMode;
}

/** Same targets and meals the paid `/api/plan` route would build, without an account. */
export function buildPersonalizedPlan(profile: UserProfile, prefs: PlanBuildPrefs = {}) {
  const favoriteMealIds = prefs.favoriteMealIds ?? [];
  const foodDislikes = prefs.foodDislikes ?? [];
  const foodLikes = prefs.foodLikes ?? [];
  const customRecipes = prefs.customRecipes ?? [];
  setCustomMeals(customRecipes);
  const targets = calcTargets(profile);
  const plan = raiseProtein(
    generatePlan(profile, mealsForPlan(customRecipes), favoriteMealIds, { favoriteMealIds, foodDislikes, foodLikes }),
    profile,
    targets,
    favoriteMealIds,
    foodDislikes,
    foodLikes,
    customRecipes,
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
  if (!plan.length) return "needs_likes";
  const unlocked = !!keep && state.access === "paid";
  return {
    ...emptyState(),
    access: unlocked || state.access === "paid" ? "paid" : state.access === "demo" ? "demo" : "none",
    planId: newPlanId(),
    profile,
    targets,
    plan: keep ? plan.map((d, i) => (d.date < today ? state.plan[i] ?? d : d)) : plan,
    logs: keep ? state.logs : {},
    groceryChecks: keep ? state.groceryChecks : {},
    adjustments: keep && state.targets?.calorieTarget === targets.calorieTarget ? state.adjustments : [],
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? [])],
    foodDislikes: [...(nextPrefs.foodDislikes ?? [])],
    foodLikes: [...(nextPrefs.foodLikes ?? [])],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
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
  if (!plan.length) return "needs_likes";
  const rebuilt = state.plan.length === plan.length ? keepLivedDays(state.plan, plan, today) : plan;
  return {
    ...state,
    profile,
    targets,
    plan: rebuilt,
    planId: state.planId || newPlanId(),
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
  if (!plan.length) return null;
  return { ...state, planId: newPlanId(), profile, targets, plan, groceryChecks: {}, adjustments: [], cycleNumber: 1, cycleStartDate: today };
}

/** Recalculate targets and rebuild today + upcoming days, keeping meals already lived. */
export function rebuildUpcomingPlan(state: AppState, today: string, profile: UserProfile, prefs?: PlanBuildPrefs): AppState | PlanProblem {
  if (!isHealthyPlan(profile)) return "unhealthy";
  const nextPrefs = prefsOf(state, prefs);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!plan.length) return "needs_likes";
  return {
    ...state,
    profile,
    targets,
    plan: keepLivedDays(state.plan, plan, today),
    groceryChecks: {},
    adjustments: state.targets?.calorieTarget === targets.calorieTarget ? state.adjustments : [],
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
  };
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
  return {
    ...state,
    plan: plan.length ? plan.map((d, i) => (d.date <= today ? state.plan[i] ?? d : d)) : state.plan,
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
  };
}

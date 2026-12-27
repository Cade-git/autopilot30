import { calcTargets, isHealthyPlan } from "./calc";
import type { CustomRecipe } from "./logic/customRecipes";
import { keepLivedDays } from "./livedPlan";
import { generatePlan, mealsForPlan, setCustomMeals } from "./plan";
import { raiseProtein } from "./protein";
import { emptyState } from "./state";
import type { AppState, UserProfile } from "./types";

export type DemoQuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-${Date.now()}`);

export interface PlanBuildPrefs {
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
  customRecipes?: readonly CustomRecipe[];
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
): AppState | "unhealthy" {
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
    settings: state.settings,
  };
}

/** Turns quiz answers into a Day-1 plan that stays locked until the demo paywall is skipped. */
export function applyDemoQuiz(
  state: AppState,
  answers: DemoQuizAnswers,
  today: string,
  edit = false,
  prefs?: PlanBuildPrefs,
): AppState | "unhealthy" {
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
  return { ...state, planId: newPlanId(), profile, targets, plan, groceryChecks: {}, adjustments: [], cycleNumber: 1, cycleStartDate: today };
}

/** Recalculate targets and rebuild today + upcoming days, keeping meals already lived. */
export function rebuildUpcomingPlan(state: AppState, today: string, profile: UserProfile, prefs?: PlanBuildPrefs): AppState | "unhealthy" {
  if (!isHealthyPlan(profile)) return "unhealthy";
  const nextPrefs = prefsOf(state, prefs);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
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
    plan: plan.map((d, i) => (d.date <= today ? state.plan[i] ?? d : d)),
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
  };
}

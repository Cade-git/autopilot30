import { markBatches } from "./batch";
import { calcTargets, isHealthyPlan } from "./calc";
import { composePlan, type ComposePrefs } from "./composePlan";
import { settlePlan } from "./kitchen";
import { livedRecipes, recipePlanMode, type RecipePlan } from "./logic/recipePlan";
import { normalizeWorkoutMode, type WorkoutMode } from "./logic/workouts";
import { keepLivedDays } from "./livedPlan";
import { emptyState } from "./state";
import type { AppState, Targets, UserProfile } from "./types";

export type DemoQuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-${Date.now()}`);

/** Why no plan was made. needs_likes: the dislikes leave nothing to eat. */
export type PlanProblem = "unhealthy" | "needs_likes";

export interface PlanBuildPrefs extends ComposePrefs {
  workoutMode?: WorkoutMode;
}

/** Same targets and meals the paid `/api/plan` route would build, without an account. */
export function buildPersonalizedPlan(profile: UserProfile, prefs: PlanBuildPrefs = {}, targets: Targets = calcTargets(profile)) {
  const { plan } = composePlan(profile, targets, prefs);
  return { targets, plan };
}

/** How a person's recipes go into a new plan. With `today`, days already lived count and stay. */
export const recipePlanOf = (state: AppState, today?: string, keepToday = false): RecipePlan => ({
  mode: recipePlanMode(state.recipePlanMode, (state.customRecipes ?? []).length),
  ...(today ? livedRecipes(state.plan, today, keepToday) : {}),
});

function prefsOf(state: AppState, extra?: PlanBuildPrefs, today?: string): PlanBuildPrefs {
  return {
    recipePlan: extra?.recipePlan ?? recipePlanOf(state, today),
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
  const nextPrefs = prefsOf(state, prefs, keep ? today : undefined);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!plan.length) return "needs_likes";
  const unlocked = !!keep && state.access === "paid";
  const made: AppState = {
    ...emptyState(),
    access: unlocked || state.access === "paid" ? "paid" : state.access === "demo" ? "demo" : "none",
    planId: newPlanId(),
    profile,
    targets,
    plan: keep ? keepLivedDays(state.plan, plan, today) : plan,
    logs: keep ? state.logs : {},
    groceryChecks: keep ? state.groceryChecks : {},
    adjustments: keep && state.targets?.calorieTarget === targets.calorieTarget ? state.adjustments : [],
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? [])],
    foodDislikes: [...(nextPrefs.foodDislikes ?? [])],
    foodLikes: [...(nextPrefs.foodLikes ?? [])],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
    pastRecipes: keep ? state.pastRecipes : [],
    recipePlanMode: state.recipePlanMode ?? null,
    recipePlanUnsent: state.recipePlanUnsent,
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
  return keep ? settlePlan(made, today) : made;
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
  const nextPrefs = prefsOf(state, prefs, today);
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs);
  if (!plan.length) return "needs_likes";
  const rebuilt = state.plan.length === plan.length ? keepLivedDays(state.plan, plan, today) : plan;
  return settlePlan({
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
  }, today);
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
  const nextPrefs = prefsOf(state, prefs, today);
  // The same answers keep the calories a check-in or a new cycle has set since.
  const kept = state.profile && state.targets && JSON.stringify(calcTargets(state.profile)) === JSON.stringify(calcTargets(profile)) ? state.targets : undefined;
  const { targets, plan } = buildPersonalizedPlan(profile, nextPrefs, kept);
  if (!plan.length) return "needs_likes";
  return settlePlan({
    ...state,
    recipesChanged: false,
    profile,
    targets,
    plan: keepLivedDays(state.plan, plan, today),
    groceryChecks: {},
    adjustments: state.targets?.calorieTarget === targets.calorieTarget ? state.adjustments : [],
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
  }, today);
}

/** Re-weight tomorrow onward after a heart tap. Today and logged days stay exactly as they are. */
export function rebuildFuturePlan(state: AppState, today: string, prefs?: PlanBuildPrefs): AppState {
  if (!state.profile || !state.targets || !state.plan.length) {
    return {
      ...state,
      favoriteMealIds: [...(prefs?.favoriteMealIds ?? state.favoriteMealIds)],
    };
  }
  const nextPrefs = prefsOf(state, { ...prefs, recipePlan: prefs?.recipePlan ?? recipePlanOf(state, today, true) }, today);
  const { plan } = buildPersonalizedPlan(state.profile, nextPrefs, state.targets);
  return {
    ...state,
    recipesChanged: false,
    plan: plan.length ? markBatches(plan.map((d, i) => (d.date <= today ? state.plan[i] ?? d : d))) : state.plan,
    favoriteMealIds: [...(nextPrefs.favoriteMealIds ?? state.favoriteMealIds)],
    foodDislikes: [...(nextPrefs.foodDislikes ?? state.foodDislikes)],
    foodLikes: [...(nextPrefs.foodLikes ?? state.foodLikes)],
    customRecipes: [...(nextPrefs.customRecipes ?? state.customRecipes ?? [])],
  };
}

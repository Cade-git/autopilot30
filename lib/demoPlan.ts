import { calcTargets, isHealthyPlan } from "./calc";
import { MEALS } from "./data/meals";
import { generatePlan } from "./plan";
import { raiseProtein } from "./protein";
import { emptyState } from "./state";
import type { AppState, UserProfile } from "./types";

export type DemoQuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-${Date.now()}`);

/** Same targets and meals the paid `/api/plan` route would build, without an account. */
export function buildPersonalizedPlan(profile: UserProfile, favoriteMealIds: readonly string[] = []) {
  const targets = calcTargets(profile);
  const plan = raiseProtein(generatePlan(profile, MEALS, favoriteMealIds), profile, targets, favoriteMealIds);
  return { targets, plan };
}

/** Turns quiz answers into a Day-1 plan on this device, without calling the paid plan API. */
export function applyLocalQuiz(
  state: AppState,
  answers: DemoQuizAnswers,
  today: string,
  edit = false,
  profileId = `user-${Date.now()}`,
): AppState | "unhealthy" {
  const keep = edit ? state.profile : null;
  const profile: UserProfile = {
    ...answers,
    id: keep?.id ?? profileId,
    startDate: keep?.startDate ?? today,
    createdAt: keep?.createdAt ?? new Date().toISOString(),
  };
  if (!isHealthyPlan(profile)) return "unhealthy";
  const { targets, plan } = buildPersonalizedPlan(profile, state.favoriteMealIds);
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
    favoriteMealIds: state.favoriteMealIds,
    settings: state.settings,
  };
}

/** Turns quiz answers into a Day-1 plan that stays locked until the demo paywall is skipped. */
export function applyDemoQuiz(
  state: AppState,
  answers: DemoQuizAnswers,
  today: string,
  edit = false,
): AppState | "unhealthy" {
  return applyLocalQuiz(state, answers, today, edit, `demo-user-${Date.now()}`);
}

/** Bypass Stripe in demo mode without replacing the quiz-generated plan. */
export function enterDemoApp(state: AppState): AppState {
  if (!state.profile || !state.targets || state.plan.length === 0) return state;
  return { ...state, access: "paid" };
}

export function restartDemoPlan(state: AppState, today: string): AppState | null {
  if (!state.profile || !state.targets) return null;
  const profile = { ...state.profile, startDate: today };
  const { targets, plan } = buildPersonalizedPlan(profile, state.favoriteMealIds);
  return { ...state, planId: newPlanId(), profile, targets, plan, groceryChecks: {}, adjustments: [] };
}

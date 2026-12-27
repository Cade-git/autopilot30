import { calcTargets, CALORIE_FLOOR, clamp, maxDeficit, rollingAverage, STEP_TARGET_MAX, STEP_TARGET_MIN } from "./calc";
import { PLAN_DAYS } from "./config";
import { addDays, daysBetween } from "./dates";
import { buildPersonalizedPlan, isUsablePlan } from "./demoPlan";
import { targetsOn } from "./checkin";
import { isRamping, MAX_CHANGE, restartWeek } from "./weekly";
import { cycleNumberOf, cycleStartDateOf } from "./cycle";
import { dayChecklist } from "./progress";
import type { AppState, DailyLog, Targets, UserProfile } from "./types";
import { kgToLb } from "./units";

const HEALTHY_LOSS_MIN = 0.5;
const HEALTHY_LOSS_MAX = 2.0;
const SOLID_ADHERENCE = 0.7;
const STEP_HIT_CONSISTENT = 0.7;
const STEP_HIT_LOW = 0.5;
const GOAL_EPSILON_KG = 0.15;

export type CalorieDecision = "plateau_cut" | "on_pace" | "rapid_relief" | "maintenance" | "hold";
export type StepDecision = "raise" | "lower" | "hold";

export interface CycleProgress {
  cycleNumber: number;
  cycleStartDate: string;
  daysElapsed: number;
  startWeightKg: number;
  latestWeightKg: number | null;
  latestWeightDate: string | null;
  weightChangeLb: number | null;
  lbPerWeek: number | null;
  checkInPct: number;
  avgSteps: number | null;
  stepTarget: number;
  stepHitPct: number;
  favoriteMealIds: string[];
  customRecipeIds: string[];
  customRecipeTitles: string[];
  goalReached: boolean;
}

export interface CycleAdaptation {
  progress: CycleProgress;
  before: Targets;
  after: Targets;
  calorieDelta: number;
  stepDelta: number;
  calorieDecision: CalorieDecision;
  stepDecision: StepDecision;
  nextCycleNumber: number;
  nextStartDate: string;
  nextProfile: UserProfile;
  summary: string;
}

const roundTo = (x: number, step: number) => Math.round((x + 1e-9) / step) * step;

function latestWeighIn(logs: Record<string, DailyLog>, start: string, today: string): { date: string; weightKg: number } | null {
  let found: { date: string; weightKg: number } | null = null;
  const last = today < start ? start : today;
  for (let date = start; date <= last; date = addDays(date, 1)) {
    const weightKg = logs[date]?.weightKg;
    if (weightKg !== undefined) found = { date, weightKg };
  }
  return found;
}

function cycleDays(state: AppState, today: string) {
  const start = cycleStartDateOf(state);
  const end = today < start ? start : today;
  return state.plan.filter((day) => day.date >= start && day.date <= end);
}

export function analyzeCycleProgress(state: AppState, today: string): CycleProgress | null {
  if (!state.profile || !state.targets) return null;
  const start = cycleStartDateOf(state) || state.profile.startDate;
  const days = cycleDays(state, today);
  const elapsed = Math.max(1, Math.min(PLAN_DAYS, daysBetween(start, today) + 1));
  const completed = days.filter((day) => dayChecklist(day, state.logs[day.date]).complete).length;
  const checkInPct = days.length ? Math.round((completed / days.length) * 100) : 0;
  const stepDays = days.filter((day) => state.logs[day.date]?.steps !== undefined);
  const avgSteps = stepDays.length
    ? Math.round(stepDays.reduce((sum, day) => sum + (state.logs[day.date]?.steps ?? 0), 0) / stepDays.length)
    : null;
  const stepHits = days.filter((day) => {
    const log = state.logs[day.date];
    return log?.stepsDone || (log?.steps ?? 0) >= targetsOn({ ...state, targets: state.targets! }, day.date).stepTarget;
  }).length;
  const weighIn = latestWeighIn(state.logs, start, today);
  const startWeightKg = state.profile.startWeightKg;
  // Prefer the 7-day rolling average of real weigh-ins; fall back to the latest logged weight.
  const averagedKg = weighIn ? rollingAverage(state.logs, weighIn.date) : null;
  const latestWeightKg = averagedKg ?? weighIn?.weightKg ?? null;
  const weightChangeLb = latestWeightKg === null ? null : kgToLb(latestWeightKg) - kgToLb(startWeightKg);
  const spanDays = weighIn ? Math.max(1, daysBetween(start, weighIn.date) || elapsed) : elapsed;
  const weeks = Math.max(spanDays / 7, 1 / 7);
  const lbPerWeek = weightChangeLb === null ? null : -weightChangeLb / weeks;
  const goalReached = latestWeightKg !== null && latestWeightKg <= state.profile.goalWeightKg + GOAL_EPSILON_KG;

  return {
    cycleNumber: cycleNumberOf(state),
    cycleStartDate: start,
    daysElapsed: elapsed,
    startWeightKg,
    latestWeightKg,
    latestWeightDate: weighIn?.date ?? null,
    weightChangeLb,
    lbPerWeek,
    checkInPct,
    avgSteps,
    stepTarget: state.targets.stepTarget,
    stepHitPct: days.length ? Math.round((stepHits / days.length) * 100) : 0,
    favoriteMealIds: [...state.favoriteMealIds],
    customRecipeIds: (state.customRecipes ?? []).map((recipe) => recipe.id),
    customRecipeTitles: (state.customRecipes ?? []).map((recipe) => recipe.title),
    goalReached,
  };
}

function calorieNudge(progress: CycleProgress): { decision: CalorieDecision; delta: number } {
  if (progress.goalReached) return { decision: "maintenance", delta: 0 };
  if (progress.lbPerWeek === null) return { decision: "hold", delta: 0 };
  if (progress.lbPerWeek > HEALTHY_LOSS_MAX) return { decision: "rapid_relief", delta: 100 };
  if (progress.lbPerWeek >= HEALTHY_LOSS_MIN) return { decision: "on_pace", delta: 0 };
  if (progress.checkInPct >= SOLID_ADHERENCE * 100) {
    return { decision: "plateau_cut", delta: -MAX_CHANGE };
  }
  return { decision: "hold", delta: 0 };
}

function stepNudge(progress: CycleProgress, calorieDecision: CalorieDecision): { decision: StepDecision; delta: number } {
  const hitRate = progress.stepHitPct / 100;
  if (calorieDecision === "plateau_cut" && hitRate >= STEP_HIT_CONSISTENT) {
    const bump = progress.avgSteps !== null && progress.avgSteps >= progress.stepTarget + 1000 ? 1000 : 500;
    return { decision: "raise", delta: bump };
  }
  if (hitRate < STEP_HIT_LOW) return { decision: "lower", delta: -1000 };
  if (hitRate < STEP_HIT_CONSISTENT) return { decision: "lower", delta: -500 };
  return { decision: "hold", delta: 0 };
}

function formatLb(lb: number): string {
  const rounded = Math.round((lb + 1e-9) * 10) / 10;
  const sign = rounded < 0 ? "−" : rounded > 0 ? "+" : "";
  return `${sign}${Math.abs(rounded).toFixed(1)} lb`;
}

function buildSummary(progress: CycleProgress, before: Targets, after: Targets, calorie: CalorieDecision, steps: StepDecision): string {
  const weightLine =
    progress.weightChangeLb === null
      ? "No weigh-ins were logged this cycle, so calorie targets stayed conservative."
      : `Weight moved ${formatLb(progress.weightChangeLb)} (${progress.lbPerWeek === null ? "pace unknown" : `${progress.lbPerWeek.toFixed(1)} lb/week`}).`;
  const calorieLine =
    calorie === "maintenance"
      ? `Goal weight is in reach, so calories move to maintenance at ${after.calorieTarget.toLocaleString("en-US")} kcal.`
      : calorie === "plateau_cut"
        ? `Loss slowed below 0.5 lb/week with ${progress.checkInPct}% of days checked in, so calories ease by ${Math.abs(after.calorieTarget - before.calorieTarget)} kcal to ${after.calorieTarget.toLocaleString("en-US")}.`
        : calorie === "rapid_relief"
          ? `Loss ran faster than 2.0 lb/week, so calories rise by ${after.calorieTarget - before.calorieTarget} kcal to ${after.calorieTarget.toLocaleString("en-US")} for a steadier pace.`
          : calorie === "on_pace"
            ? `Loss stayed on a healthy pace, so calories stay near ${after.calorieTarget.toLocaleString("en-US")} kcal for the new weight.`
            : `Calories hold at ${after.calorieTarget.toLocaleString("en-US")} kcal.`;
  const stepLine =
    steps === "raise"
      ? `Daily steps rise from ${before.stepTarget.toLocaleString("en-US")} to ${after.stepTarget.toLocaleString("en-US")}.`
      : steps === "lower"
        ? `Daily steps ease from ${before.stepTarget.toLocaleString("en-US")} to ${after.stepTarget.toLocaleString("en-US")} so the target stays realistic.`
        : `Daily steps stay at ${after.stepTarget.toLocaleString("en-US")}.`;
  const favs = progress.favoriteMealIds.length
    ? `Next month leans into ${progress.favoriteMealIds.length} favorite meal${progress.favoriteMealIds.length === 1 ? "" : "s"}`
    : "Next month keeps a varied rotation";
  const recipes = progress.customRecipeTitles.length
    ? ` and ${progress.customRecipeTitles.slice(0, 3).join(", ")}`
    : "";
  return [
    weightLine,
    `You checked in on ${progress.checkInPct}% of days.`,
    calorieLine,
    `Protein floor is ${after.proteinFloorG} g.`,
    stepLine,
    `${favs}${recipes}.`,
  ].join(" ");
}

/** Pure preview of the next 30-day cycle. Safe to call on Day 1 or Day 12. */
export function previewCycleAdaptation(state: AppState, today: string): CycleAdaptation | null {
  if (!state.profile || !state.targets) return null;
  const progress = analyzeCycleProgress(state, today);
  if (!progress) return null;

  const latestKg = progress.latestWeightKg ?? state.profile.startWeightKg;
  // Start from where the weekly checks left off.
  const plain = { targets: state.targets, adjustments: state.adjustments };
  const current = targetsOn(plain, today);
  const lastWeek = addDays(today, -6);
  // Never more than one step a week: a weekly change made in the last days counts as this review's.
  const movedThisWeek = state.adjustments.some((a) => a.approved && a.startsOn >= lastWeek && a.calorieTarget !== targetsOn(plain, addDays(lastWeek, -1)).calorieTarget);
  const nudge = calorieNudge(progress);
  const calorie = movedThisWeek && nudge.decision !== "maintenance" ? { decision: "hold" as const, delta: 0 } : nudge;
  // Somebody still climbing to their step goal keeps climbing.
  const ramping = isRamping({ ...state, profile: state.profile, targets: state.targets }, today);
  const steps = ramping ? { decision: "hold" as const, delta: 0 } : stepNudge(progress, calorie.decision);
  const nextSteps = ramping ? current.stepTarget : clamp(current.stepTarget + steps.delta, STEP_TARGET_MIN, STEP_TARGET_MAX);
  const maintaining = progress.goalReached || state.profile.goalWeightKg >= latestKg;
  const nextProfile: UserProfile = {
    ...state.profile,
    startWeightKg: latestKg,
    goalWeightKg: maintaining ? latestKg : state.profile.goalWeightKg,
    startDate: today,
    ...(ramping ? {} : { dailyStepTarget: nextSteps }),
  };
  const base = calcTargets({ ...nextProfile, usualSteps: state.personal.usualSteps?.band });
  const floor = CALORIE_FLOOR[state.profile.sex];
  let calorieTarget = base.calorieTarget;
  if (calorie.decision === "plateau_cut") {
    const lowest = Math.max(floor, base.tdee - maxDeficit(latestKg));
    calorieTarget = Math.min(current.calorieTarget, Math.ceil(Math.max(lowest, current.calorieTarget + calorie.delta) / 10) * 10);
  } else if (calorie.decision === "rapid_relief") {
    calorieTarget = roundTo(Math.max(floor, current.calorieTarget + calorie.delta), 10);
  } else if (calorie.decision === "on_pace") {
    calorieTarget = roundTo(Math.max(floor, clamp(base.calorieTarget, current.calorieTarget - MAX_CHANGE, current.calorieTarget + MAX_CHANGE)), 10);
  } else if (calorie.decision === "hold") {
    calorieTarget = roundTo(Math.max(floor, current.calorieTarget), 10);
  } else if (calorie.decision === "maintenance") {
    calorieTarget = roundTo(Math.max(floor, base.calorieTarget), 10);
  }
  const after: Targets = {
    ...base,
    calorieTarget,
    stepTarget: nextSteps,
    proteinFloorG: base.proteinFloorG,
    floorApplied: calorieTarget <= floor && base.tdee > floor,
  };

  return {
    progress,
    before: current,
    after,
    calorieDelta: after.calorieTarget - current.calorieTarget,
    stepDelta: after.stepTarget - current.stepTarget,
    calorieDecision: calorie.decision,
    stepDecision: steps.decision,
    nextCycleNumber: cycleNumberOf(state) + 1,
    nextStartDate: today,
    nextProfile,
    summary: buildSummary(progress, current, after, calorie.decision, steps.decision),
  };
}

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `cycle-${Date.now()}`);

/** Apply a previewed adaptation: new targets, cycle N+1, and a fresh favorite-weighted plan. */
export function applyCycleAdaptation(state: AppState, today: string, preview = previewCycleAdaptation(state, today)): AppState | null {
  if (!preview || !state.profile) return null;
  const { plan } = buildPersonalizedPlan(preview.nextProfile, {
    favoriteMealIds: state.favoriteMealIds,
    foodDislikes: state.foodDislikes,
    foodLikes: state.foodLikes,
    customRecipes: state.customRecipes,
    personal: state.personal,
  });
  if (!isUsablePlan(plan)) return null;
  return {
    ...state,
    planId: newPlanId(),
    profile: preview.nextProfile,
    targets: preview.after,
    plan,
    groceryChecks: {},
    adjustments: [],
    personal: restartWeek(state.personal, today),
    cycleNumber: preview.nextCycleNumber,
    cycleStartDate: preview.nextStartDate,
  };
}

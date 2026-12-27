import { CALORIE_FLOOR } from "./calc";
import { PLAN_DAYS } from "./config";
import { addDays, daysBetween } from "./dates";
import type { Personal } from "./logic/personal";
import { rampedSteps } from "./logic/stepRamp";
import type { Adjustment, AppState, DailyLog, DailyPlan, Targets, UserProfile } from "./types";

/**
 * The plan check-in. After two full weeks of data it compares this week's average weight
 * with last week's and may propose ONE small change. Nothing changes without approval.
 */
const WINDOW = 7;
const MIN_WEIGH_INS = 4; // per week; fewer is noise
const STALL_KG = 0.2; // less than this lost in a week counts as "the same"
const FAST_LOSS = 0.01; // more than 1% of body weight in a week is too quick
const CALORIE_STEP = 100;
const STEP_BUMP = 1500;
const STEP_CAP = 12000;
const MEALS_ON_TRACK = 0.8;
const STEPS_ON_TRACK = 0.7;
const SNOOZE_DAYS = 7;

export type CheckInKind =
  | "lower_calories"
  | "add_steps"
  | "raise_calories"
  | "reached_goal" // at goal but still eating to lose: go up to holding steady
  | "stay_course" // stalled, but the plan was not really followed
  | "at_limit"; // stalled, and there is nothing safe left to change

export interface CheckIn {
  kind: CheckInKind;
  thisWeekKg: number;
  lastWeekKg: number;
  mealsPct: number;
  stepsPct: number;
  current: Pick<Targets, "calorieTarget" | "stepTarget">;
  proposed: Pick<Targets, "calorieTarget" | "stepTarget">;
}

type PlanState = Pick<AppState, "plan" | "logs" | "adjustments"> & { profile: UserProfile; targets: Targets };

/**
 * The targets in force on a date: the quiz result plus the latest approved change. Steps climb toward their goal
 * from what the person usually walks, unless they set their own. Leave out `personal` to get the full step goal.
 */
export function targetsOn(
  state: Pick<PlanState, "targets" | "adjustments"> & { profile?: UserProfile | null; personal?: Personal },
  date: string,
): Targets {
  const latest = state.adjustments.filter((a) => a.approved && a.startsOn <= date).at(-1);
  const targets = latest
    ? { ...state.targets, calorieTarget: latest.calorieTarget, stepTarget: latest.stepTarget }
    : state.targets;
  if (!state.personal?.usualSteps || state.profile?.dailyStepTarget !== undefined) return targets;
  const stepTarget = rampedSteps(state.personal.usualSteps, targets.stepTarget, date);
  return stepTarget === targets.stepTarget ? targets : { ...targets, stepTarget };
}

function weekAverage(logs: Record<string, DailyLog>, lastDate: string): number | null {
  const weights: number[] = [];
  for (let i = 0; i < WINDOW; i++) {
    const w = logs[addDays(lastDate, -i)]?.weightKg;
    if (w !== undefined) weights.push(w);
  }
  return weights.length >= MIN_WEIGH_INS ? weights.reduce((a, b) => a + b, 0) / weights.length : null;
}

/** Two whole weeks must pass after the start, or after the last approved change. */
function isDue(state: PlanState, today: string): boolean {
  const { profile, adjustments } = state;
  const last = adjustments.at(-1);
  const lastApproved = adjustments.filter((a) => a.approved).at(-1);
  const baseline = lastApproved && lastApproved.startsOn > profile.startDate ? lastApproved.startsOn : profile.startDate;
  if (daysBetween(baseline, today) < WINDOW * 2) return false;
  if (last && !last.approved && daysBetween(last.decidedOn, today) < SNOOZE_DAYS) return false;
  // A change starts tomorrow, so there has to be a tomorrow.
  return daysBetween(profile.startDate, today) + 1 < PLAN_DAYS;
}

export function getCheckIn(state: PlanState, today: string): CheckIn | null {
  const { profile, plan, logs } = state;
  if (!isDue(state, today)) return null;

  // Finished days only: today is still in progress.
  const end = addDays(today, -1);
  const thisWeekKg = weekAverage(logs, end);
  const lastWeekKg = weekAverage(logs, addDays(end, -WINDOW));
  if (thisWeekKg === null || lastWeekKg === null) return null;


  const start = addDays(end, -(WINDOW * 2 - 1));
  const days: DailyPlan[] = plan.filter((d) => d.date >= start && d.date <= end);
  const meals = days.flatMap((d) => d.meals);
  const mealsRate = meals.filter((m) => m.eaten).length / meals.length;
  const stepsRate = days.filter((d) => logs[d.date]?.stepsDone).length / days.length;

  const { calorieTarget, stepTarget } = targetsOn({ targets: state.targets, adjustments: state.adjustments }, today);
  const current = { calorieTarget, stepTarget };
  const result = (kind: CheckInKind, change: Partial<typeof current> = {}): CheckIn => ({
    kind,
    thisWeekKg,
    lastWeekKg,
    mealsPct: Math.round(mealsRate * 100),
    stepsPct: Math.round(stepsRate * 100),
    current,
    proposed: { ...current, ...change },
  });

  const losing = profile.goalWeightKg < profile.startWeightKg;
  if (losing && thisWeekKg <= profile.goalWeightKg) {
    const steady = Math.round(state.targets.tdee / 10) * 10;
    return calorieTarget < steady ? result("reached_goal", { calorieTarget: steady }) : null;
  }
  const lost = lastWeekKg - thisWeekKg;
  if (lost > lastWeekKg * FAST_LOSS) return result("raise_calories", { calorieTarget: calorieTarget + CALORIE_STEP });
  // Someone maintaining or gaining has nothing to un-stall.
  if (!losing) return null;
  if (lost >= STALL_KG) return null;
  // Eating less is the wrong answer when the current plan has not been tried yet.
  if (mealsRate < MEALS_ON_TRACK || stepsRate < STEPS_ON_TRACK) return result("stay_course");

  if (calorieTarget - CALORIE_STEP >= CALORIE_FLOOR[profile.sex]) {
    return result("lower_calories", { calorieTarget: calorieTarget - CALORIE_STEP });
  }
  if (stepTarget < STEP_CAP) return result("add_steps", { stepTarget: Math.min(stepTarget + STEP_BUMP, STEP_CAP) });
  return result("at_limit");
}

export const isProposal = (c: CheckIn) =>
  c.kind === "lower_calories" || c.kind === "add_steps" || c.kind === "raise_calories" || c.kind === "reached_goal";

export function decide(checkIn: CheckIn, approved: boolean, today: string): Adjustment {
  return { decidedOn: today, startsOn: addDays(today, 1), approved, ...checkIn.proposed };
}

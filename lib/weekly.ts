import { calcTargets, CALORIE_FLOOR, expectedLbPerWeek, maxDeficit } from "./calc";
import { getCheckIn, targetsOn, type CheckIn } from "./checkin";
import { PLAN_DAYS } from "./config";
import { addDays, daysBetween } from "./dates";
import { isDemo, isFilming } from "./demo";
import { MAX_CHANGES, type Personal, type WeeklyChange } from "./logic/personal";
import { rampedSteps } from "./logic/stepRamp";
import type { Adjustment, AppState, DailyLog, Targets, UserProfile } from "./types";
import { kgToLb } from "./units";

/**
 * The weekly check. It compares this week's average weight with last week's, and that with what the chosen pace
 * should give, then moves calories a little when the two are clearly apart. It holds steady when unsure.
 */
export const WEEK = 7;
/** Weigh-ins needed in the last 7 days, and in the 7 before them to have something to compare with. */
export const MIN_WEIGH_INS = 3;
export const MIN_FOLLOWED = 0.6;
/** The most calories may move in a week. */
export const MAX_CHANGE = 100;
const SMALL_CHANGE = 50;
/** Pounds a week. Closer to plan than this is ordinary scale noise. */
const ON_TRACK_LB = 0.25;
const CLEARLY_OFF_LB = 0.5;

type Ready = Pick<AppState, "plan" | "logs" | "adjustments" | "personal"> & { profile: UserProfile; targets: Targets };

export type HoldReason = "few_weigh_ins" | "not_followed" | "on_track" | "at_limit" | "not_losing";
export type WeeklyResult =
  | { kind: "not_due" }
  | { kind: "hold"; why: HoldReason }
  | { kind: "change"; change: WeeklyChange; startsOn: string };

function weighIns(logs: Record<string, DailyLog>, lastDate: string): { kg: number; daysAgo: number }[] {
  return Array.from({ length: WEEK }, (_, i) => ({ kg: logs[addDays(lastDate, -i)]?.weightKg, daysAgo: i }))
    .filter((w): w is { kg: number; daysAgo: number } => w.kg !== undefined);
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Share of meals eaten and step goals met over the last 7 finished days. */
export function followedShare(state: Pick<Ready, "plan" | "logs">, today: string): number {
  const days = state.plan.filter((d) => d.date >= addDays(today, -WEEK) && d.date < today);
  const done = days.reduce((n, d) => n + d.meals.filter((m) => m.eaten).length + Number(!!state.logs[d.date]?.stepsDone), 0);
  const all = days.reduce((n, d) => n + d.meals.length + 1, 0);
  return all ? done / all : 0;
}

/** The last day calories changed or were checked. A week has to pass before the next look. */
function lastChecked(state: Ready): string {
  let calories = state.targets.calorieTarget;
  let last = state.profile.startDate;
  for (const a of state.adjustments) {
    if (!a.approved) continue;
    if (a.calorieTarget !== calories && a.startsOn > last) last = a.startsOn;
    calories = a.calorieTarget;
  }
  const checked = state.personal.weekly?.checkedOn;
  return checked && checked > last ? checked : last;
}

export function weeklyCheck(state: Ready, today: string): WeeklyResult {
  const { profile, logs, personal } = state;
  // The last day has no tomorrow to change.
  if (daysBetween(lastChecked(state), today) < WEEK || daysBetween(profile.startDate, today) >= PLAN_DAYS - 1) return { kind: "not_due" };

  const now = weighIns(logs, today);
  const before = weighIns(logs, addDays(today, -WEEK));
  if (now.length < MIN_WEIGH_INS || before.length < MIN_WEIGH_INS) return { kind: "hold", why: "few_weigh_ins" };
  if (followedShare(state, today) < MIN_FOLLOWED) return { kind: "hold", why: "not_followed" };

  const nowKg = mean(now.map((w) => w.kg));
  const beforeKg = mean(before.map((w) => w.kg));
  if (profile.goalWeightKg >= profile.startWeightKg || nowKg <= profile.goalWeightKg) return { kind: "hold", why: "not_losing" };

  // Weigh-ins on uneven days: scale to the time that really passed between the two averages.
  const daysApart = WEEK + mean(before.map((w) => w.daysAgo)) - mean(now.map((w) => w.daysAgo));
  const actual = (kgToLb(beforeKg - nowKg) / Math.max(daysApart, 5)) * WEEK;
  const expected = expectedLbPerWeek(profile.pace, nowKg);
  const ahead = actual - expected;
  if (Math.abs(ahead) < ON_TRACK_LB) return { kind: "hold", why: "on_track" };

  const step = Math.abs(ahead) >= CLEARLY_OFF_LB ? MAX_CHANGE : SMALL_CHANGE;
  const from = targetsOn(state, today).calorieTarget;
  const { tdee } = calcTargets({ ...profile, startWeightKg: nowKg });
  // Down to the safety floor or a loss of 1% of body weight a week, whichever is higher. Up to what they burn.
  const lowest = Math.ceil(Math.max(CALORIE_FLOOR[profile.sex], tdee - maxDeficit(nowKg)) / 10) * 10;
  const highest = Math.max(Math.floor(tdee / 10) * 10, lowest);
  const to = ahead > 0 ? Math.min(from + step, highest) : Math.max(from - step, lowest);
  if (ahead > 0 ? to <= from : to >= from) return { kind: "hold", why: "at_limit" };

  const day = state.plan.find((d) => d.date === today);
  const started = !!day?.meals.some((m) => m.eaten) || !!logs[today]?.extraFoods?.length;
  const oneDecimal = (x: number) => Math.round(x * 10) / 10;
  return {
    kind: "change",
    startsOn: started ? addDays(today, 1) : today,
    change: {
      date: today, from, to,
      reason: ahead > 0 ? "too_fast" : "too_slow",
      actualLb: oneDecimal(actual), expectedLb: oneDecimal(expected),
    },
  };
}

/** Starts the seven days over, after calories were set some other way. */
export const restartWeek = (p: Personal, today: string): Personal => ({ ...p, weekly: { changes: [], ...p.weekly, checkedOn: today } });

/** Runs the check and saves what it decided. Returns the same state when there is nothing to save. */
export function applyWeeklyCheck(state: AppState, today: string): AppState {
  if (!state.profile || !state.targets || !state.plan.length || isDemo(state) || isFilming(state)) return state;
  const ready = { ...state, profile: state.profile, targets: state.targets };
  const result = weeklyCheck(ready, today);
  if (result.kind === "not_due") return state;
  // Too little to go on: look again tomorrow instead of in a week.
  if (result.kind === "hold" && (result.why === "few_weigh_ins" || result.why === "not_followed")) return state;
  if (result.kind === "hold") return { ...state, personal: restartWeek(state.personal, today) };
  const adjustment: Adjustment = {
    decidedOn: today, startsOn: result.startsOn, approved: true,
    calorieTarget: result.change.to,
    // The full goal, not today's place on the way up.
    stepTarget: targetsOn({ targets: ready.targets, adjustments: ready.adjustments }, result.startsOn).stepTarget,
  };
  const changes = [...(state.personal.weekly?.changes ?? []), result.change].slice(-MAX_CHANGES);
  return {
    ...state,
    adjustments: [...state.adjustments, adjustment].slice(-20),
    personal: { ...state.personal, weekly: { ...state.personal.weekly, checkedOn: today, changes } },
  };
}

/** The change to tell them about on Today, for a week or until they close it. */
export function weeklyNote(state: Pick<AppState, "personal" | "adjustments">, today: string): { change: WeeklyChange; startsTomorrow: boolean } | null {
  const change = state.personal.weekly?.changes.at(-1);
  if (!change || change.date > today || daysBetween(change.date, today) >= WEEK || state.personal.weekly?.noteClosed === change.date) return null;
  const adjustment = state.adjustments.findLast((a) => a.approved && a.decidedOn === change.date && a.calorieTarget === change.to);
  // The plan was rebuilt since, so this no longer describes it.
  if (!adjustment) return null;
  return { change, startsTomorrow: adjustment.startsOn > today };
}

export function weeklyNoteText({ change, startsTomorrow }: { change: WeeklyChange; startsTomorrow: boolean }): string {
  const by = Math.abs(change.to - change.from);
  const text = change.reason === "too_fast"
    ? `We nudged your calories up ${by} because you're losing faster than planned.`
    : `We nudged your calories down ${by} because you're losing slower than planned.`;
  return startsTomorrow ? `${text} It starts tomorrow.` : text;
}

export function isRamping(state: Pick<AppState, "personal" | "adjustments"> & { profile: UserProfile; targets: Targets }, today: string): boolean {
  const usual = state.personal.usualSteps;
  if (!usual || state.profile.dailyStepTarget !== undefined) return false;
  const goal = targetsOn({ targets: state.targets, adjustments: state.adjustments }, today).stepTarget;
  return rampedSteps(usual, goal, today) < goal;
}

/**
 * The questions still worth asking. Calories now move by themselves each week, so only the check-ins about
 * reaching the goal, walking more, or giving the plan a fair try are left. The sample user keeps them all.
 */
export function planCheckIn(state: Ready & Pick<AppState, "settings">, today: string): CheckIn | null {
  const checkIn = getCheckIn(state, today);
  if (!checkIn || isDemo(state as unknown as AppState)) return checkIn;
  if (checkIn.kind === "lower_calories" || checkIn.kind === "raise_calories") return null;
  if ((checkIn.kind === "add_steps" || checkIn.kind === "at_limit") && isRamping(state, today)) return null;
  return checkIn;
}

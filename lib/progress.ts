import { rollingAverage } from "./calc";
import { addDays, daysBetween } from "./dates";
import { WATER_TARGET } from "./dayExtras";
import type { AppState, DailyLog, DailyPlan, Targets, UserProfile } from "./types";

type Logs = Record<string, DailyLog>;

export interface DayChecklist {
  mealsEaten: number;
  mealsTotal: number;
  mealsDone: boolean;
  stepsDone: boolean;
  weighInDone: boolean;
  doneCount: number; // 0–3
  complete: boolean;
}

export function dayChecklist(day: DailyPlan, log: DailyLog | undefined): DayChecklist {
  const mealsEaten = day.meals.filter((m) => m.eaten).length;
  const mealsDone = mealsEaten === day.meals.length;
  const stepsDone = log?.stepsDone === true;
  const weighInDone = log?.weightKg !== undefined;
  const doneCount = Number(mealsDone) + Number(stepsDone) + Number(weighInDone);
  return {
    mealsEaten,
    mealsTotal: day.meals.length,
    mealsDone,
    stepsDone,
    weighInDone,
    doneCount,
    complete: doneCount === 3,
  };
}

/** Consecutive complete days ending today, or yesterday if today is still open. */
export function streak(plan: DailyPlan[], logs: Logs, today: string): number {
  const byDate = new Map(plan.map((d) => [d.date, d]));
  const lastDate = plan.at(-1)?.date;
  if (!lastDate) return 0;
  // Once the 30 days are over, the plan's final day stands in for "today".
  let date = today > lastDate ? lastDate : today;

  let count = 0;
  let first = true;
  for (let day = byDate.get(date); day; day = byDate.get(date)) {
    const log = logs[date];
    if (!log?.forgiven) {
      if (dayChecklist(day, log).complete) count++;
      else if (!first) break;
    }
    first = false;
    date = addDays(date, -1);
  }
  return count;
}

/** Completed items ÷ (3 × elapsed days, forgiven days excluded), whole percent. */
export function adherence(plan: DailyPlan[], logs: Logs, today: string): number {
  const days = plan.filter((d) => d.date <= today && !logs[d.date]?.forgiven);
  if (!days.length) return 0;
  const done = days.reduce((sum, d) => sum + dayChecklist(d, logs[d.date]).doneCount, 0);
  return Math.round((done / (3 * days.length)) * 100);
}

/** Incomplete days before today that have not been forgiven yet. */
export function missedDays(plan: DailyPlan[], logs: Logs, today: string): DailyPlan[] {
  return plan.filter(
    (d) => d.date < today && !logs[d.date]?.forgiven && !dayChecklist(d, logs[d.date]).complete,
  );
}

export type DayStatus = "complete" | "partial" | "missed" | "forgiven" | "today" | "future";

export function dayStatus(day: DailyPlan, log: DailyLog | undefined, today: string): DayStatus {
  if (day.date > today) return "future";
  if (log?.forgiven) return "forgiven";
  const c = dayChecklist(day, log);
  if (c.complete) return "complete";
  if (c.doneCount > 0 || c.mealsEaten > 0) return "partial";
  return day.date === today ? "today" : "missed";
}

/* ---------- This week, the goal date and the badge ---------- */

const WEEK = 7;

export interface Consistency {
  score: number | null; // the average of the parts that count
  meals: number | null;
  steps: number | null;
  water: number | null; // null when none was logged: it is optional
}

/**
 * Whole percents over the last seven days. Today only counts what is already done, so a morning never looks like a
 * failure and every tap moves the number up. Forgiven days don't count.
 */
export function weeklyConsistency(plan: DailyPlan[], logs: Logs, today: string): Consistency {
  const from = addDays(today, 1 - WEEK);
  const sum = { meals: [0, 0], steps: [0, 0], water: [0, 0] };
  const add = (part: number[], done: number, of: number) => { part[0] += done; part[1] += of; };
  for (const day of plan) {
    const log = logs[day.date];
    if (day.date < from || day.date > today || log?.forgiven) continue;
    const open = day.date === today;
    const eaten = day.meals.filter((m) => m.eaten).length;
    const steps = Number(log?.stepsDone === true);
    const water = Math.min(log?.water ?? 0, WATER_TARGET);
    add(sum.meals, eaten, open ? eaten : day.meals.length);
    add(sum.steps, steps, open ? steps : 1);
    add(sum.water, water, open ? water : WATER_TARGET);
  }
  const pct = ([done, of]: number[]) => (of ? Math.round((done / of) * 100) : null);
  const meals = pct(sum.meals);
  const steps = pct(sum.steps);
  const water = sum.water[0] ? pct(sum.water) : null;
  const parts = [meals, steps, water].filter((p) => p !== null);
  return { meals, steps, water, score: parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null };
}

const KCAL_PER_KG = 7700;
const TREND_DAYS = 28;
const MIN_TREND_WEIGH_INS = 4;
const MIN_TREND_SPAN = 7;
const FULL_TREND_SPAN = 21; // from here on the scale alone decides
const MAX_WEEKLY_LOSS = 0.01; // never promise more than 1% of body weight a week
const MIN_WEEKLY_LOSS_KG = 0.05;
const MAX_DAYS_AHEAD = 730;
const HEAD_START_MEALS = 9;

/** Least-squares slope of the recent weigh-ins, in kg a day (negative while losing). */
export function weightTrend(logs: Logs, today: string): { kgPerDay: number; span: number } | null {
  const from = addDays(today, 1 - TREND_DAYS);
  const points = Object.entries(logs)
    .filter(([date, l]) => date >= from && date <= today && l.weightKg !== undefined)
    .map(([date, l]) => ({ x: daysBetween(from, date), y: l.weightKg! }));
  if (points.length < MIN_TREND_WEIGH_INS) return null;
  const xs = points.map((p) => p.x);
  const span = Math.max(...xs) - Math.min(...xs);
  if (span < MIN_TREND_SPAN) return null;
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const mx = mean(xs);
  const my = mean(points.map((p) => p.y));
  const top = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  const bottom = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  return { kgPerDay: top / bottom, span };
}

type ProgressState = Pick<AppState, "plan" | "logs"> & { profile: UserProfile; targets: Targets };

export type Projection =
  | { kind: "maintaining" | "reached" | "no_date"; currentKg: number }
  | {
      kind: "date";
      currentKg: number;
      weeklyLossKg: number;
      date: string;
      earliest: string;
      latest: string;
      basis: "plan" | "blend" | "scale"; // where the pace comes from
    };

/**
 * When the goal weight would be reached at the pace so far. With few weigh-ins that pace is what the calorie target
 * should bring, times the share of planned meals really eaten. As weigh-ins come in, the scale takes over.
 */
export function projectGoal({ plan, logs, profile, targets }: ProgressState, today: string): Projection {
  const weighed = Object.keys(logs).filter((d) => d <= today && logs[d].weightKg !== undefined).sort();
  const currentKg = weighed.length ? rollingAverage(logs, weighed.at(-1)!)! : profile.startWeightKg;
  if (profile.goalWeightKg >= profile.startWeightKg) return { kind: "maintaining", currentKg };
  const left = currentKg - profile.goalWeightKg;
  if (left < 0.05) return { kind: "reached", currentKg };

  const past = plan.filter((d) => d.date < today && !logs[d.date]?.forgiven).flatMap((d) => d.meals);
  // Starts at the full plan and lets real days take over, so one bad first day does not decide the date.
  const followed = (past.filter((m) => m.eaten).length + HEAD_START_MEALS) / (past.length + HEAD_START_MEALS);
  const planned = (Math.max(targets.tdee - targets.calorieTarget, 0) / KCAL_PER_KG) * followed;
  const trend = weightTrend(logs, today);
  const weight = trend ? Math.min(trend.span / FULL_TREND_SPAN, 1) : 0;
  const perDay = Math.min(weight * -(trend?.kgPerDay ?? 0) + (1 - weight) * planned, (currentKg * MAX_WEEKLY_LOSS) / WEEK);
  if (perDay * WEEK < MIN_WEEKLY_LOSS_KG) return { kind: "no_date", currentKg };
  const days = Math.ceil(left / perDay);
  if (days > MAX_DAYS_AHEAD) return { kind: "no_date", currentKg };
  return {
    kind: "date",
    currentKg,
    weeklyLossKg: perDay * WEEK,
    date: addDays(today, days),
    // Weight loss slows down more often than it speeds up, so the later side is wider.
    earliest: addDays(today, Math.round(days * 0.85)),
    latest: addDays(today, Math.round(days * 1.25)),
    basis: weight === 0 ? "plan" : weight < 1 ? "blend" : "scale",
  };
}

export interface PaceBadge {
  kind: "starting" | "on_track" | "adjust" | "reached";
  label: string;
  reason: string;
}

const ON_TRACK_SCORE = 60;

export function paceBadge(state: ProgressState, today: string): PaceBadge {
  const { plan, logs, profile } = state;
  const projection = projectGoal(state, today);
  if (projection.kind === "reached") return { kind: "reached", label: "Goal reached", reason: "Your 7-day average is at your goal weight." };
  const adjust = (reason: string): PaceBadge => ({ kind: "adjust", label: "Adjust Pace", reason });
  if (plan.filter((d) => d.date < today && !logs[d.date]?.forgiven).length < 3) {
    return { kind: "starting", label: "Just started", reason: "Three days of meals and steps are enough for a first read." };
  }

  const week = weeklyConsistency(plan, logs, today);
  if ((week.score ?? 0) < ON_TRACK_SCORE) {
    const [weakest] = ([["meals", week.meals], ["steps", week.steps], ["water", week.water]] as const)
      .filter(([, v]) => v !== null).sort((a, b) => a[1]! - b[1]!);
    const tip = { meals: "Marking meals as eaten", steps: "Hitting your step goal", water: "Drinking your water" }[weakest?.[0] ?? "meals"];
    return adjust(`${tip} is the quickest way back this week.`);
  }
  // The first two weeks are mostly water, so the scale is only judged after them.
  const trend = weightTrend(logs, today);
  if (trend && trend.span >= WEEK * 2 && daysBetween(profile.startDate, today) >= WEEK * 2 && projection.kind !== "maintaining") {
    const weekly = -trend.kgPerDay * WEEK;
    if (weekly > projection.currentKg * MAX_WEEKLY_LOSS) return adjust("You're losing faster than 1% a week. Eating a little more protects your muscle.");
    if (weekly < 0.1) return adjust("Your weight has held steady for two weeks. Watch for a plan check-in on Today.");
  }
  return { kind: "on_track", label: "On Track", reason: week.score === null ? "Keep going." : `${week.score}% of this week's plan done.` };
}

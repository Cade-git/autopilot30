import { rollingAverage } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import { adherence, dayChecklist } from "@/lib/progress";
import type { DailyLog, DailyPlan, UnitSystem } from "@/lib/types";
import { formatWeight, formatWeightChange } from "@/lib/units";

type Logs = Record<string, DailyLog>;

export function completedDays(plan: DailyPlan[], logs: Logs, today: string): number {
  return plan.filter((d) => d.date <= today && !logs[d.date]?.forgiven && dayChecklist(d, logs[d.date]).complete).length;
}

/** Latest rolling average minus the average from 7 days earlier, or the earliest average in the last week. */
export function weekTrend(logs: Logs, today: string): { deltaKg: number; fullWeek: boolean } | null {
  const latest = rollingAverage(logs, today);
  if (latest === null) return null;
  const prior = rollingAverage(logs, addDays(today, -7));
  if (prior !== null) return { deltaKg: latest - prior, fullWeek: true };
  for (let i = 6; i >= 1; i--) {
    const earlier = rollingAverage(logs, addDays(today, -i));
    if (earlier !== null) return { deltaKg: latest - earlier, fullWeek: false };
  }
  return null;
}

export function trendLabel(trend: { deltaKg: number; fullWeek: boolean } | null, units: UnitSystem): string | null {
  if (!trend) return null;
  const change = formatWeightChange(trend.deltaKg, units);
  return trend.fullWeek ? `7-day trend ${change}` : `Trend ${change}`;
}

/**
 * The trend line of the top card. Until there is a full week to compare, the trend covers the same days as "Since
 * start", and the same number under two names makes people look for a difference: then it is left out.
 */
export function trendLine(trend: { deltaKg: number; fullWeek: boolean } | null, units: UnitSystem, sinceStart?: string): string | null {
  if (trend && !trend.fullWeek && formatWeightChange(trend.deltaKg, units) === sinceStart) return null;
  return trendLabel(trend, units);
}

export function todayPaceStatus(doneCount: number, mealsEaten: number, complete: boolean): string {
  if (complete) return "All core targets hit";
  if (doneCount > 0 || mealsEaten > 0) return "On pace today";
  return "Today is still open";
}

/** Day 1 with nothing missed yet: a brand-new plan, not a catch-up. */
export function isFreshStartDay(plan: DailyPlan[], today: string): boolean {
  const elapsed = plan.filter((d) => d.date <= today);
  return elapsed.length === 1 && elapsed[0].date === today;
}

export function planPaceStatus(plan: DailyPlan[], logs: Logs, today: string): string {
  const elapsed = plan.filter((d) => d.date <= today && !logs[d.date]?.forgiven);
  if (!elapsed.length) return "Today is still open";
  if (isFreshStartDay(plan, today)) return "Fresh start";
  const done = completedDays(plan, logs, today);
  const todayDay = elapsed.find((d) => d.date === today);
  const todayOpen = !!todayDay && !dayChecklist(todayDay, logs[today]).complete;
  // After "Reset Without Guilt" every earlier day is forgiven, and the card has to agree with the reset.
  const earlier = plan.filter((d) => d.date < today);
  if (todayOpen && earlier.length > 0 && earlier.every((d) => logs[d.date]?.forgiven)) return "Fresh start";
  const expected = todayOpen ? Math.max(elapsed.length - 1, 0) : elapsed.length;
  // Today counts once it is finished. Until then it would mark down somebody who has missed nothing.
  const rate = adherence(plan, logs, todayOpen ? addDays(today, -1) : today);
  if (done >= expected && rate >= 70) return "On pace";
  if (rate >= 40) return "Building consistency";
  return "Catching up";
}

/** A change is only good news when it moves toward the person's own goal. A goal above the start weight is a gain. */
export function movesTowardGoal(changeKg: number, startKg: number, goalKg: number): boolean {
  const wanted = goalKg - startKg;
  return Math.abs(changeKg) >= 0.05 && wanted !== 0 && Math.sign(changeKg) === Math.sign(wanted);
}

export interface ProgressTile {
  label: string;
  value: string;
  good?: boolean;
}

/**
 * The number tiles under the top card. A tile appears when it has something to say: no dashes before the first
 * weigh-in, no "0.0" from a single weigh-in, and no zero on a brand-new Day 1.
 */
export function progressTiles({ averagesKg, weighIns, units, startKg, goalKg, followed, fresh }: {
  /** The 7-day average on each day that has one, oldest first. */
  averagesKg: number[];
  weighIns: number;
  units: UnitSystem;
  startKg: number;
  goalKg: number;
  followed: number;
  fresh: boolean;
}): ProgressTile[] {
  const tiles: ProgressTile[] = [];
  const latest = averagesKg.at(-1);
  if (latest !== undefined) tiles.push({ label: "7-day average", value: formatWeight(latest, units) });
  if (latest !== undefined && weighIns >= 2) {
    const change = latest - averagesKg[0];
    tiles.push({ label: "Since start", value: formatWeightChange(change, units), good: movesTowardGoal(change, startKg, goalKg) });
  }
  if (followed > 0 || !fresh) tiles.push({ label: "Days followed", value: String(followed) });
  return tiles;
}

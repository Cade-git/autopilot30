import { rollingAverage } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import type { DailyLog, DailyPlan, UnitSystem } from "@/lib/types";
import { formatWeightChange } from "@/lib/units";

type Logs = Record<string, DailyLog>;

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

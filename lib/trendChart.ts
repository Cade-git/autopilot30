import { weightSeries } from "./calc";
import { addDays, daysBetween } from "./dates";
import type { Projection } from "./progress";
import type { DailyLog } from "./types";

export interface TrendPoint {
  date: string;
  weightKg: number | null;
  avgKg: number | null;
  projectedKg: number | null;
}

export type TrendView = "recent" | "goal";

const RECENT_DAYS = 35;
const RECENT_AHEAD = 14;

export interface TrendData {
  start: string;
  end: string;
  points: TrendPoint[]; // one per day
  hasGoalView: boolean;
}

/** Everything the weight chart draws, one entry per day. Weights stay in kg. */
export function trendData(logs: Record<string, DailyLog>, startDate: string, today: string, goalKg: number, projection: Projection, view: TrendView): TrendData {
  const weighed = Object.keys(logs).filter((d) => d <= today && logs[d].weightKg !== undefined).sort();
  const first = weighed[0] && weighed[0] < startDate ? weighed[0] : startDate < today ? startDate : today;
  const from = view === "recent" && daysBetween(first, today) > RECENT_DAYS ? addDays(today, -RECENT_DAYS) : first;
  const last = weighed.at(-1) ?? today;
  const goalDate = projection.kind === "date" ? projection.date : null;
  const aheadLimit = addDays(today, RECENT_AHEAD);
  const end = goalDate === null ? today : view === "goal" || goalDate < aheadLimit ? goalDate : aheadLimit;
  const perDay = goalDate ? (projection.currentKg - goalKg) / Math.max(daysBetween(last, goalDate), 1) : 0;

  const past = new Map(weightSeries(logs, from, today).map((p) => [p.date, p]));
  const points = Array.from({ length: daysBetween(from, end) + 1 }, (_, i) => {
    const date = addDays(from, i);
    const p = past.get(date);
    return {
      date,
      weightKg: p?.weightKg ?? null,
      // After the last weigh-in the average would only drift because old days drop out of it.
      avgKg: date <= last ? p?.avgKg ?? null : null,
      projectedKg: goalDate && date >= last ? projection.currentKg - perDay * daysBetween(last, date) : null,
    };
  });
  return { start: from, end, points, hasGoalView: goalDate !== null && goalDate > aheadLimit };
}

/** Round numbers that cover the values, three to six of them. */
export function niceTicks(min: number, max: number): number[] {
  const span = Math.max(max - min, 1);
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => Math.ceil(max / s) - Math.floor(min / s) <= 5 && s >= span / 5) ?? 200;
  const from = Math.floor(min / step);
  const to = Math.max(Math.ceil(max / step), from + 2);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

/** Evenly spaced days, first and last included. */
export function dateTicks(start: string, end: string, count: number): string[] {
  const days = daysBetween(start, end);
  const n = Math.min(count, days + 1);
  if (n < 2) return [start];
  return Array.from({ length: n }, (_, i) => addDays(start, Math.round((days * i) / (n - 1))));
}

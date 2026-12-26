import { WEEK_COUNT, weekIndexFor, weekRange } from "./groceries";
import type { DailyPlan } from "./types";

export interface PlanWeek {
  week: number;
  from: number;
  to: number;
  days: DailyPlan[];
}

/** Group the 30-day plan into grocery-aligned weeks 1–5. */
export function planWeeks(plan: DailyPlan[]): PlanWeek[] {
  return Array.from({ length: WEEK_COUNT }, (_, index) => {
    const { from, to } = weekRange(index);
    return {
      week: index + 1,
      from,
      to,
      days: plan.filter((day) => day.dayNumber >= from && day.dayNumber <= to),
    };
  });
}

export function defaultPlanDay(currentDay: number): number {
  return Math.min(30, Math.max(1, currentDay));
}

export function weekForDay(dayNumber: number): number {
  return weekIndexFor(dayNumber);
}

/** Today and later days can still be swapped; past days stay view-only. */
export function canSwapPlanDay(dayNumber: number, currentDay: number): boolean {
  return dayNumber >= currentDay;
}

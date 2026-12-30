/** Geometry for the 30-day plan curve. Weights and pace use the same units. Positive pace means loss. */
export const PLAN_DAYS = 30;

export function thirtyDayChange(weeklyPace: number): number {
  return weeklyPace * (PLAN_DAYS / 7);
}

/** Share of the way from start to goal that 30 days of the plan covers. */
export function dropFraction(start: number, goal: number, weeklyPace: number): number {
  const span = start - goal;
  if (span === 0) return 0;
  return Math.min(1, thirtyDayChange(weeklyPace) / span);
}

/** Estimated weight after the 30-day plan. Never past the goal, and never the wrong side of the start. */
export function thirtyDayEstimate(start: number, goal: number, weeklyPace: number): number {
  const raw = start - thirtyDayChange(weeklyPace);
  if (goal < start) return Math.max(goal, Math.min(start, raw));
  if (goal > start) return Math.min(goal, Math.max(start, raw));
  return start;
}

import { addDays, daysBetween } from "../dates";

export const STEP_BANDS = ["under_3k", "3_6k", "6_9k", "9k_plus"] as const;
export type StepBand = (typeof STEP_BANDS)[number];
export const isStepBand = (v: unknown): v is StepBand => STEP_BANDS.includes(v as StepBand);

export const STEP_BAND_LABEL: Record<StepBand, string> = { under_3k: "Under 3k", "3_6k": "3–6k", "6_9k": "6–9k", "9k_plus": "9k+" };
/** About the middle of each answer. */
export const STEP_BAND_LEVEL: Record<StepBand, number> = { under_3k: 2000, "3_6k": 4500, "6_9k": 7500, "9k_plus": 9500 };

export const FIRST_STEP_UP = 1000;
export const WEEKLY_STEP_UP = 750;

/** Where the ramp ends: the usual target for their activity, but never fewer steps than they already walk. */
export const rampGoal = (band: StepBand, activityTarget: number) => Math.max(activityTarget, STEP_BAND_LEVEL[band]);

/** The step goal on a date: today's level plus 1,000, then 750 more each week until the goal. */
export function rampedSteps(usual: { band: StepBand; since: string } | null | undefined, goal: number, date: string): number {
  if (!usual) return goal;
  const weeks = Math.max(0, Math.floor(daysBetween(usual.since, date) / 7));
  return Math.min(goal, STEP_BAND_LEVEL[usual.band] + FIRST_STEP_UP + WEEKLY_STEP_UP * weeks);
}

/** The day the goal is reached. */
export function rampEnds(usual: { band: StepBand; since: string }, goal: number): string {
  const missing = goal - STEP_BAND_LEVEL[usual.band] - FIRST_STEP_UP;
  return addDays(usual.since, Math.max(0, Math.ceil(missing / WEEKLY_STEP_UP)) * 7);
}

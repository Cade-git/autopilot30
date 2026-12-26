import { PLAN_DAYS } from "./config";
import { daysBetween } from "./dates";
import type { AppState, UserProfile } from "./types";

export const DEFAULT_CYCLE_NUMBER = 1;

export function normalizeCycleNumber(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000 ? value : DEFAULT_CYCLE_NUMBER;
}

export function cycleStartDateOf(
  state: Pick<AppState, "cycleStartDate" | "profile"> | { cycleStartDate?: string; profile?: UserProfile | null },
): string {
  return state.cycleStartDate || state.profile?.startDate || "";
}

export function cycleNumberOf(state: Pick<AppState, "cycleNumber"> | { cycleNumber?: number }): number {
  return normalizeCycleNumber(state.cycleNumber);
}

/** Day 30 of the active cycle, or any later day, counts as complete. */
export function isCycleComplete(
  state: Pick<AppState, "cycleStartDate" | "profile">,
  today: string,
): boolean {
  const start = cycleStartDateOf(state);
  if (!start || !today) return false;
  return daysBetween(start, today) + 1 >= PLAN_DAYS;
}

export function cycleDayNumber(
  state: Pick<AppState, "cycleStartDate" | "profile">,
  today: string,
): number {
  const start = cycleStartDateOf(state);
  if (!start || !today) return 1;
  return Math.max(1, daysBetween(start, today) + 1);
}

import { WEEK_COUNT, weekIndexFor, weekRange } from "./groceries";

/** The next grocery week, in the last two days of the one before it. Null the rest of the time. */
export function nextShopWeek(dayNumber: number): number | null {
  const week = weekIndexFor(dayNumber);
  return week + 1 < WEEK_COUNT && weekRange(week).to - dayNumber < 2 ? week + 1 : null;
}

/** This few things left to buy counts as shopped. */
const NEARLY_DONE = 3;

/** The grocery week to open. Near the end of a week that is shopped for, that is the next one. */
export function groceryWeekToOpen(dayNumber: number, leftToBuy: number): number {
  return (leftToBuy <= NEARLY_DONE ? nextShopWeek(dayNumber) : null) ?? weekIndexFor(dayNumber);
}

/** `?week=2` as a week index, or null when it isn't one. */
export function weekFromParam(value: string | null): number | null {
  const week = Number(value);
  return Number.isInteger(week) && week >= 1 && week <= WEEK_COUNT ? week - 1 : null;
}

export function defaultPlanDay(currentDay: number): number {
  return Math.min(30, Math.max(1, currentDay));
}

/** Today and later days can still be swapped; past days stay view-only. */
export function canSwapPlanDay(dayNumber: number, currentDay: number): boolean {
  return dayNumber >= currentDay;
}

import { parseDateKey } from "@/lib/dates";
import { WEEKDAYS, type Weekday } from "@/lib/logic/pushSchedule";

/** The last day the "Your week is ready" card was answered on this phone. */
export const WEEK_CARD_KEY = "easylean:week-card";
/** With fewer days than this left in the plan there is no week to show. */
export const WEEK_CARD_DAYS = 3;

/** Once a week, on the day they chose for the reminder of the same name, until it is answered. */
export const weekCardDue = (today: string, day: Weekday, answered: string | null): boolean =>
  WEEKDAYS[parseDateKey(today).getDay()] === day && answered !== today;

export function readWeekCard(): string | null {
  try {
    return window.localStorage.getItem(WEEK_CARD_KEY);
  } catch {
    return null;
  }
}

export function writeWeekCard(day: string): void {
  try {
    window.localStorage.setItem(WEEK_CARD_KEY, day);
  } catch {
    // Blocked: it is still put away until the app is opened again.
  }
}

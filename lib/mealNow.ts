import type { DailyPlan, MealSlot, PlannedMeal } from "./types";

/** From this hour on, the day is about this meal. Before the first one it is about whatever comes first. */
const LUNCH_FROM = 11;
const DINNER_FROM = 16;

/** Which of the day's meals an hour belongs to. Null before the first one it changes for. */
export const slotAt = (hour: number): MealSlot | null => (hour >= DINNER_FROM ? "dinner" : hour >= LUNCH_FROM ? "lunch" : null);

/**
 * The meal Today puts on its card: the first one not eaten yet from this time of day on, so dinner is there at 4:30 PM
 * without ticking breakfast first. With nothing left from here on, it is the first one not eaten at all. Meals that were
 * passed over stay one tap away in the rows. `hour` is null for a day that is not today.
 * lib/ui/openingScript.ts follows the same hours before the app's code is here.
 */
export function mealNow(day: DailyPlan, hour: number | null): PlannedMeal | undefined {
  const slot = hour === null ? null : slotAt(hour);
  const from = slot ? Math.max(0, day.meals.findIndex((m) => m.slot === slot)) : 0;
  return day.meals.slice(from).find((m) => !m.eaten) ?? day.meals.find((m) => !m.eaten);
}

export const MEAL_HOURS = { lunch: LUNCH_FROM, dinner: DINNER_FROM } as const;

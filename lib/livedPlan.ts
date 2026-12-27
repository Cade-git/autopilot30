import type { DailyPlan } from "./types";

/**
 * After a settings or preference rebuild, keep days already lived and any meal
 * already marked eaten today. Upcoming uneaten meals take the new plan.
 */
export function keepLivedDays(previous: readonly DailyPlan[], rebuilt: DailyPlan[], today: string): DailyPlan[] {
  const byDate = new Map(previous.map((day) => [day.date, day]));
  return rebuilt.map((day) => {
    const old = byDate.get(day.date);
    if (!old) return day;
    if (day.date < today) return old;
    if (day.date > today) return day;
    return {
      ...day,
      meals: day.meals.map((meal) => {
        const prev = old.meals.find((item) => item.slot === meal.slot);
        return prev?.eaten ? { ...prev, slot: meal.slot } : meal;
      }),
    };
  });
}

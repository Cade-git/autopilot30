import { fitsSlot, getMeal, mealExists } from "./plan";
import type { DailyPlan } from "./types";

function stillOnRebuiltPlan(rebuilt: readonly DailyPlan[], mealId: string): boolean {
  return rebuilt.some((day) => day.meals.some((meal) => meal.mealId === mealId || meal.originalMealId === mealId));
}

/**
 * After a settings or preference rebuild, keep days already lived.
 * Today keeps a meal when it was eaten, swapped, or still appears on the rebuilt
 * plan, so a reload or background rebuild cannot reshuffle Day 1. Meals that the
 * new plan dropped (diet change, dislike) are replaced.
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
        if (!prev) return meal;
        if (prev.eaten || prev.swapCount > 0) return { ...prev, slot: meal.slot };
        if (
          mealExists(prev.mealId) &&
          fitsSlot(getMeal(prev.mealId), meal.slot) &&
          stillOnRebuiltPlan(rebuilt, prev.mealId)
        ) {
          return { ...prev, slot: meal.slot };
        }
        return meal;
      }),
    };
  });
}

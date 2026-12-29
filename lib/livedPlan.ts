import { isCustomRecipeId } from "./logic/customRecipes";
import { MEALS } from "./data/meals";
import { fitsSlot, getMeal, mealExists } from "./plan";
import type { DailyPlan, PlannedMeal } from "./types";

function stillOnRebuiltPlan(rebuilt: readonly DailyPlan[], mealId: string): boolean {
  return rebuilt.some((day) => day.meals.some((meal) => meal.mealId === mealId || meal.originalMealId === mealId));
}

function canKeepUnchanged(prev: PlannedMeal, slot: PlannedMeal["slot"], rebuilt: readonly DailyPlan[]): boolean {
  return mealExists(prev.mealId) && fitsSlot(getMeal(prev.mealId), slot) && stillOnRebuiltPlan(rebuilt, prev.mealId);
}

/**
 * After a settings or preference rebuild, keep days already lived.
 * Today keeps a meal when it was eaten, swapped, or still appears on the rebuilt
 * plan, so a reload or background rebuild cannot reshuffle Day 1. Meals that the
 * new plan dropped (diet change, dislike) are replaced. A kept meal is never
 * allowed to duplicate another slot on the same day.
 */
export function keepLivedDays(previous: readonly DailyPlan[], rebuilt: DailyPlan[], today: string): DailyPlan[] {
  const byDate = new Map(previous.map((day) => [day.date, day]));
  return capWeeklyRecipes(rebuilt.map((day) => {
    const old = byDate.get(day.date);
    if (!old) return day;
    if (day.date < today) return old;
    if (day.date > today) return day;

    const rows = day.meals.map((meal) => {
      const prev = old.meals.find((item) => item.slot === meal.slot);
      if (!prev) return { meal, kept: false, locked: false };
      if (prev.eaten || prev.swapCount > 0) return { meal: { ...prev, slot: meal.slot }, kept: false, locked: true };
      return { meal, kept: false, locked: false, prev };
    });

    const used = new Set(rows.filter((row) => row.locked).map((row) => row.meal.mealId));
    for (const row of rows) {
      if (row.locked || !row.prev) continue;
      if (canKeepUnchanged(row.prev, row.meal.slot, rebuilt) && !used.has(row.prev.mealId)) {
        row.meal = { ...row.prev, slot: row.meal.slot };
        row.kept = true;
        used.add(row.prev.mealId);
      }
    }

    // A rebuilt slot can still collide with a kept-unchanged meal. Prefer the rebuild for that kept slot.
    let changed = true;
    while (changed) {
      changed = false;
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.meal.mealId, (counts.get(row.meal.mealId) ?? 0) + 1);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row.kept || (counts.get(row.meal.mealId) ?? 0) < 2) continue;
        row.meal = day.meals[i];
        row.kept = false;
        changed = true;
      }
    }

    return { ...day, meals: rows.map((row) => row.meal) };
  }), today);
}

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

/** After today's kept meals are restored, a recipe still appears at most twice in its week. */
function capWeeklyRecipes(plan: DailyPlan[], today: string): DailyPlan[] {
  const next = plan.map((day) => ({ ...day, meals: day.meals.map((meal) => ({ ...meal })) }));
  for (let week = 0; week <= weekOf(next.length || 1); week++) {
    const counts = new Map<string, number>();
    for (const day of next) {
      if (weekOf(day.dayNumber) !== week) continue;
      for (const meal of day.meals) {
        if (isCustomRecipeId(meal.mealId)) counts.set(meal.mealId, (counts.get(meal.mealId) ?? 0) + 1);
      }
    }
    for (const [id, count] of counts) {
      let extra = count - 2;
      for (let i = next.length - 1; i >= 0 && extra > 0; i--) {
        const day = next[i];
        if (day.date < today || weekOf(day.dayNumber) !== week) continue;
        day.meals = day.meals.map((meal) => {
          if (extra <= 0 || meal.mealId !== id || meal.eaten) return meal;
          const taken = new Set(day.meals.map((item) => item.mealId));
          const swap = MEALS.find((item) => fitsSlot(item, meal.slot) && !taken.has(item.id));
          if (!swap) return meal;
          extra -= 1;
          return { ...meal, mealId: swap.id, originalMealId: swap.id, swapCount: 0 };
        });
      }
    }
  }
  return next;
}

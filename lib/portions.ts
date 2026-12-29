import { getFastFood } from "./data/fastFood";
import { getMeal } from "./plan";
import type { DailyPlan, Ingredient, MealSlot } from "./types";

/** Portions move in quarter servings. */
const STEP = 0.25;

/**
 * Servings of each generated meal so the day lands on the calorie target or just above
 * it. Never below: the target already includes the 1,350 / 1,600 kcal safety floor.
 */
function originalPortions(day: DailyPlan, calorieTarget: number): Map<MealSlot, number> {
  const rows = day.meals.map((m) => ({ slot: m.slot, kcal: getMeal(m.originalMealId).calories, portion: 0 }));
  const factor = calorieTarget / rows.reduce((sum, r) => sum + r.kcal, 0);
  for (const r of rows) r.portion = Math.floor(factor / STEP) * STEP;

  for (;;) {
    const missing = calorieTarget - rows.reduce((sum, r) => sum + r.kcal * r.portion, 0);
    if (missing <= 0) break;
    // Finish with the smallest bump that is enough; until then feed the biggest gap.
    const enough = rows.filter((r) => r.kcal * STEP >= missing).sort((a, b) => a.kcal - b.kcal)[0];
    const hungriest = [...rows].sort((a, b) => (factor - b.portion) * b.kcal - (factor - a.portion) * a.kcal)[0];
    (enough ?? hungriest).portion += STEP;
  }
  return new Map(rows.map((r) => [r.slot, r.portion]));
}

export interface SlotPortion {
  /** Servings of the current meal. */
  portion: number;
  /** For a fast-food order: how far it falls short of what this slot was meant to supply. */
  shortfallKcal: number;
}

/**
 * Each slot keeps the calories its generated meal was given, so swapping one meal never
 * changes the portions of the others.
 */
export function dayPortions(day: DailyPlan, calorieTarget: number): Record<MealSlot, SlotPortion> {
  const original = originalPortions(day, calorieTarget);
  return Object.fromEntries(
    day.meals.map((m) => {
      const base = original.get(m.slot)!;
      const budget = base * getMeal(m.originalMealId).calories;
      const portion =
        m.mealId === m.originalMealId ? base : Math.ceil(budget / getMeal(m.mealId).calories / STEP - 1e-9) * STEP;
      const order = m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId) : undefined;
      return [m.slot, { portion, shortfallKcal: order ? Math.max(0, Math.round(budget - order.calories)) : 0 }];
    }),
  ) as Record<MealSlot, SlotPortion>;
}

/** Ingredient amount for a portion, rounded to something you can measure. */
export function scaleIngredient({ qty, unit }: Ingredient, portion: number): number {
  if (portion === 1) return qty;
  const scaled = qty * portion;
  if (unit === "count" && scaled >= 10) return Math.round(scaled);
  const step = unit === "oz" ? 0.5 : unit === "g" || unit === "ml" ? 1 : 0.25;
  return Math.max(step, Math.round(scaled / step) * step);
}

/** `scale` is how many servings of a person's own recipe one planned portion holds. */
export function formatPortion(planned: number, scale = 1): string {
  const exact = planned * scale;
  const portion = Math.max(0.25, Math.round(exact * 4) / 4);
  const about = Math.abs(portion - exact) > 0.01 ? "about " : "";
  const whole = Math.floor(portion);
  const frac = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[portion - whole] ?? "";
  return `${about}${whole || ""}${frac} ${portion <= 1 ? "serving" : "servings"}`;
}

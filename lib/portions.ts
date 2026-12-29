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

/** Swap matching already uses ±75 kcal; a swapped day may land at most this far over target. */
export const SWAP_DAY_KCAL_TOLERANCE = 75;

function quarterFloor(value: number): number {
  return Math.max(STEP, Math.floor(value / STEP + 1e-9) * STEP);
}

function dayKcal(day: DailyPlan, portions: Record<MealSlot, number>): number {
  return day.meals.reduce((sum, meal) => sum + getMeal(meal.mealId).calories * (portions[meal.slot] ?? 0), 0);
}

/**
 * Pick a swapped-meal portion that keeps the day at or under target.
 * A small +75 kcal overshoot is allowed only when every at-or-under option would
 * otherwise collapse the slot; prefer at/under whenever a quarter-serving fits.
 */
function swapPortion(budget: number, mealKcal: number, otherKcal: number, calorieTarget: number): number {
  const kcal = Math.max(1, mealKcal);
  const maxPortion = 3;
  const candidates: number[] = [];
  for (let portion = STEP; portion <= maxPortion + 1e-9; portion += STEP) candidates.push(Math.round(portion * 100) / 100);

  const under = candidates.filter((portion) => otherKcal + kcal * portion <= calorieTarget + 1e-6);
  if (under.length) {
    return under.reduce((best, portion) => {
      const bestGap = Math.abs(kcal * best - budget);
      const gap = Math.abs(kcal * portion - budget);
      if (gap < bestGap - 1e-6) return portion;
      if (Math.abs(gap - bestGap) <= 1e-6 && kcal * portion <= budget + 1e-6 && kcal * best > budget) return portion;
      return best;
    });
  }

  const tolerable = candidates.filter((portion) => otherKcal + kcal * portion <= calorieTarget + SWAP_DAY_KCAL_TOLERANCE + 1e-6);
  if (tolerable.length) return tolerable[0];
  return quarterFloor(budget / kcal);
}

/**
 * Each slot keeps the calories its generated meal was given, so swapping one meal never
 * changes the portions of the others. Swapped portions prefer a day total at or under target.
 */
export function dayPortions(day: DailyPlan, calorieTarget: number): Record<MealSlot, SlotPortion> {
  const original = originalPortions(day, calorieTarget);
  const chosen = new Map<MealSlot, number>();
  for (const meal of day.meals) {
    chosen.set(meal.slot, meal.mealId === meal.originalMealId ? original.get(meal.slot)! : original.get(meal.slot)!);
  }

  for (const meal of day.meals) {
    if (meal.mealId === meal.originalMealId) continue;
    const budget = original.get(meal.slot)! * getMeal(meal.originalMealId).calories;
    const others = day.meals.reduce((sum, row) => {
      if (row.slot === meal.slot) return sum;
      const portion = chosen.get(row.slot) ?? original.get(row.slot)!;
      return sum + getMeal(row.mealId).calories * portion;
    }, 0);
    chosen.set(meal.slot, swapPortion(budget, getMeal(meal.mealId).calories, others, calorieTarget));
  }

  // If several swaps still push the day over target, shave swapped slots from the largest first.
  const swappedSlots = day.meals.filter((meal) => meal.mealId !== meal.originalMealId).map((meal) => meal.slot);
  for (let guard = 0; guard < 16; guard++) {
    const total = dayKcal(day, Object.fromEntries(chosen) as Record<MealSlot, number>);
    if (total <= calorieTarget + 1e-6) break;
    const slot = swappedSlots
      .filter((item) => (chosen.get(item) ?? 0) > STEP)
      .sort((a, b) => (chosen.get(b) ?? 0) - (chosen.get(a) ?? 0))[0];
    if (!slot) break;
    chosen.set(slot, Math.round(((chosen.get(slot) ?? STEP) - STEP) * 100) / 100);
  }

  return Object.fromEntries(
    day.meals.map((m) => {
      const base = original.get(m.slot)!;
      const budget = base * getMeal(m.originalMealId).calories;
      const portion = chosen.get(m.slot) ?? base;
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
  const step = unit === "oz" ? 0.5 : 0.25;
  return Math.max(step, Math.round(scaled / step) * step);
}

export function formatPortion(portion: number): string {
  const whole = Math.floor(portion);
  const frac = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[portion - whole] ?? "";
  return `${whole || ""}${frac} ${portion <= 1 ? "serving" : "servings"}`;
}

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

/** Swap matching already uses ±75 kcal; a swapped day should land inside that band. */
export const SWAP_DAY_KCAL_TOLERANCE = 75;
const MAX_PORTION = 3;
const PORTION_CHOICES = Array.from({ length: Math.round(MAX_PORTION / STEP) }, (_, i) => Math.round((i + 1) * STEP * 100) / 100);

function dayTotals(day: DailyPlan, portions: Map<MealSlot, number>): { kcal: number; proteinG: number } {
  return day.meals.reduce(
    (sum, meal) => {
      const food = getMeal(meal.mealId);
      const portion = portions.get(meal.slot) ?? 0;
      return { kcal: sum.kcal + food.calories * portion, proteinG: sum.proteinG + food.proteinG * portion };
    },
    { kcal: 0, proteinG: 0 },
  );
}

function portionDistance(day: DailyPlan, original: Map<MealSlot, number>, chosen: Map<MealSlot, number>): number {
  return day.meals.reduce((sum, meal) => sum + Math.abs((chosen.get(meal.slot) ?? 0) - (original.get(meal.slot) ?? 0)), 0);
}

interface DayScore {
  both: boolean;
  proteinOk: boolean;
  kcalOk: boolean;
  notFarUnder: boolean;
  kcalGap: number;
  proteinGap: number;
  move: number;
}

function scoreDay(
  totals: { kcal: number; proteinG: number },
  calorieTarget: number,
  proteinFloorG: number,
  move: number,
): DayScore {
  const kcalGap = Math.abs(totals.kcal - calorieTarget);
  const proteinGap = Math.max(0, proteinFloorG - totals.proteinG);
  const kcalOk = totals.kcal >= calorieTarget - SWAP_DAY_KCAL_TOLERANCE - 1e-6 && totals.kcal <= calorieTarget + SWAP_DAY_KCAL_TOLERANCE + 1e-6;
  const proteinOk = proteinFloorG <= 0 || totals.proteinG + 1e-6 >= proteinFloorG;
  return {
    both: kcalOk && proteinOk,
    proteinOk,
    kcalOk,
    notFarUnder: totals.kcal >= calorieTarget - SWAP_DAY_KCAL_TOLERANCE - 1e-6,
    kcalGap,
    proteinGap,
    move,
  };
}

function betterScore(next: DayScore, best: DayScore | null): boolean {
  if (!best) return true;
  if (next.both !== best.both) return next.both;
  if (next.proteinOk !== best.proteinOk) return next.proteinOk;
  if (next.notFarUnder !== best.notFarUnder) return next.notFarUnder;
  if (next.kcalOk !== best.kcalOk) return next.kcalOk;
  if (Math.abs(next.proteinGap - best.proteinGap) > 1e-6) return next.proteinGap < best.proteinGap;
  if (Math.abs(next.kcalGap - best.kcalGap) > 1e-6) return next.kcalGap < best.kcalGap;
  return next.move < best.move - 1e-9;
}

/** True when some quarter-serving assignment can hit the kcal band and protein floor. */
export function swapScaleFeasible(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): boolean {
  const slots = day.meals.filter((meal) => !meal.fastFoodOrderId);
  if (!slots.length) return true;
  const locked = day.meals.filter((meal) => meal.fastFoodOrderId);
  const lockedTotals = locked.reduce(
    (sum, meal) => {
      const order = getFastFood(meal.fastFoodOrderId!);
      return { kcal: sum.kcal + (order?.calories ?? 0), proteinG: sum.proteinG + (order?.proteinG ?? 0) };
    },
    { kcal: 0, proteinG: 0 },
  );

  const walk = (index: number, kcal: number, proteinG: number): boolean => {
    if (index === slots.length) {
      return (
        kcal >= calorieTarget - SWAP_DAY_KCAL_TOLERANCE - 1e-6 &&
        kcal <= calorieTarget + SWAP_DAY_KCAL_TOLERANCE + 1e-6 &&
        (proteinFloorG <= 0 || proteinG + 1e-6 >= proteinFloorG)
      );
    }
    const food = getMeal(slots[index].mealId);
    for (const portion of PORTION_CHOICES) {
      if (walk(index + 1, kcal + food.calories * portion, proteinG + food.proteinG * portion)) return true;
    }
    return false;
  };
  return walk(0, lockedTotals.kcal, lockedTotals.proteinG);
}

/**
 * After a swap, rescale quarter servings across unlocked slots so the day lands
 * within target ±75 kcal and at or above the protein floor whenever that is feasible.
 */
function rebalanceSwappedDay(
  day: DailyPlan,
  original: Map<MealSlot, number>,
  calorieTarget: number,
  proteinFloorG: number,
): Map<MealSlot, number> {
  const unlocked = day.meals.filter((meal) => !meal.fastFoodOrderId);
  const chosen = new Map<MealSlot, number>();
  for (const meal of day.meals) chosen.set(meal.slot, original.get(meal.slot) ?? 1);

  let best: Map<MealSlot, number> | null = null;
  let bestScore: DayScore | null = null;
  const walk = (index: number) => {
    if (index === unlocked.length) {
      const score = scoreDay(dayTotals(day, chosen), calorieTarget, proteinFloorG, portionDistance(day, original, chosen));
      if (betterScore(score, bestScore)) {
        bestScore = score;
        best = new Map(chosen);
      }
      return;
    }
    const slot = unlocked[index].slot;
    for (const portion of PORTION_CHOICES) {
      chosen.set(slot, portion);
      walk(index + 1);
    }
  };
  if (unlocked.length) walk(0);
  return best ?? chosen;
}

/**
 * Unswapped days keep the generated portions. After a swap, portions may move up or
 * down, including on the other slots, so the day stays near target and the protein floor.
 */
export function dayPortions(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): Record<MealSlot, SlotPortion> {
  const original = originalPortions(day, calorieTarget);
  const swapped = day.meals.some((meal) => meal.mealId !== meal.originalMealId);
  const chosen = swapped ? rebalanceSwappedDay(day, original, calorieTarget, proteinFloorG) : original;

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

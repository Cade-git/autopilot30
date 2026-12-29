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

export function isSingleUnitMeal(meal: { singleUnit?: boolean; name: string }): boolean {
  if (meal.singleUnit) return true;
  return /\b(wrap|burrito|bowl|shake|smoothie|sandwich|quesadilla|taco|bar)s?\b/i.test(meal.name);
}

export function allowedSwapPortions(mealId: string, slot: MealSlot, swappedPick: boolean, slotBudgetKcal: number): number[] {
  const meal = getMeal(mealId);
  const single = isSingleUnitMeal(meal);
  if (swappedPick) {
    const farUnder = !single && meal.calories < slotBudgetKcal * 0.85;
    return farUnder ? [1, 1.5] : [1];
  }
  if (single) return slot === "snack" ? [1, 2] : [1];
  if (slot === "snack") return [0.5, 0.75, 1, 1.25, 1.5, 2];
  return [0.75, 1, 1.25, 1.5];
}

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

interface DayScore {
  kcalOk: boolean;
  proteinG: number;
  nonOne: number;
  doubledSnack: boolean;
  mainThreeQuarter: boolean;
  kcalGap: number;
}

function scoreDay(totals: { kcal: number; proteinG: number }, calorieTarget: number, chosen: Map<MealSlot, number>, day: DailyPlan): DayScore {
  const kcalGap = Math.abs(totals.kcal - calorieTarget);
  const kcalOk = totals.kcal >= calorieTarget - SWAP_DAY_KCAL_TOLERANCE - 1e-6 && totals.kcal <= calorieTarget + SWAP_DAY_KCAL_TOLERANCE + 1e-6;
  let nonOne = 0;
  let doubledSnack = false;
  let mainThreeQuarter = false;
  for (const meal of day.meals) {
    const portion = chosen.get(meal.slot) ?? 1;
    if (Math.abs(portion - 1) > 1e-6) nonOne += 1;
    if (meal.slot === "snack" && Math.abs(portion - 2) < 1e-6) doubledSnack = true;
    if (meal.slot !== "snack" && Math.abs(portion - 0.75) < 1e-6) mainThreeQuarter = true;
  }
  return { kcalOk, proteinG: totals.proteinG, nonOne, doubledSnack, mainThreeQuarter, kcalGap };
}

function betterScore(next: DayScore, best: DayScore | null): boolean {
  if (!best) return true;
  if (next.kcalOk !== best.kcalOk) return next.kcalOk;
  if (next.kcalOk && best.kcalOk) {
    if (Math.abs(next.proteinG - best.proteinG) > 1e-6) return next.proteinG > best.proteinG;
    if (next.nonOne !== best.nonOne) return next.nonOne < best.nonOne;
    if (next.doubledSnack !== best.doubledSnack) return !next.doubledSnack;
    if (next.mainThreeQuarter !== best.mainThreeQuarter) return next.mainThreeQuarter;
    return next.kcalGap < best.kcalGap - 1e-6;
  }
  if (Math.abs(next.kcalGap - best.kcalGap) > 1e-6) return next.kcalGap < best.kcalGap;
  if (Math.abs(next.proteinG - best.proteinG) > 1e-6) return next.proteinG > best.proteinG;
  return next.nonOne < best.nonOne;
}

function swappedSlots(day: DailyPlan) {
  return day.meals.filter((meal) => meal.mealId !== meal.originalMealId && !meal.fastFoodOrderId);
}

function searchSwapPortions(day: DailyPlan, original: Map<MealSlot, number>, calorieTarget: number, proteinFloorG: number): Map<MealSlot, number> {
  const unlocked = day.meals.filter((meal) => !meal.fastFoodOrderId);
  const chosen = new Map<MealSlot, number>();
  for (const meal of day.meals) chosen.set(meal.slot, 1);

  let best: Map<MealSlot, number> | null = null;
  let bestScore: DayScore | null = null;
  const walk = (index: number) => {
    if (index === unlocked.length) {
      const totals = dayTotals(day, chosen);
      const doubledSnack = day.meals.some((meal) => meal.slot === "snack" && Math.abs((chosen.get(meal.slot) ?? 1) - 2) < 1e-6);
      if (doubledSnack && totals.kcal > calorieTarget + SWAP_DAY_KCAL_TOLERANCE + 1e-6) return;
      const score = scoreDay(totals, calorieTarget, chosen, day);
      if (betterScore(score, bestScore)) {
        bestScore = score;
        best = new Map(chosen);
      }
      return;
    }
    const meal = unlocked[index];
    const budget = (original.get(meal.slot) ?? 1) * getMeal(meal.originalMealId).calories;
    const swappedPick = meal.mealId !== meal.originalMealId;
    for (const portion of allowedSwapPortions(meal.mealId, meal.slot, swappedPick, budget)) {
      chosen.set(meal.slot, portion);
      walk(index + 1);
    }
  };
  if (unlocked.length) walk(0);
  if (!best && unlocked.length) {
    const retry = (index: number) => {
      if (index === unlocked.length) {
        const score = scoreDay(dayTotals(day, chosen), calorieTarget, chosen, day);
        if (betterScore(score, bestScore)) {
          bestScore = score;
          best = new Map(chosen);
        }
        return;
      }
      const meal = unlocked[index];
      const budget = (original.get(meal.slot) ?? 1) * getMeal(meal.originalMealId).calories;
      for (const portion of allowedSwapPortions(meal.mealId, meal.slot, meal.mealId !== meal.originalMealId, budget)) {
        chosen.set(meal.slot, portion);
        retry(index + 1);
      }
    };
    retry(0);
  }
  return best ?? chosen;
}

/** True when some allowed swap portion set can land inside the calorie band. */
export function swapScaleFeasible(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): boolean {
  if (!swappedSlots(day).length) return true;
  const original = originalPortions(day, calorieTarget);
  const chosen = searchSwapPortions(day, original, calorieTarget, proteinFloorG);
  const totals = dayTotals(day, chosen);
  return Math.abs(totals.kcal - calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE + 1e-6;
}

/** Calorie note only when no allowed combination fits the band; otherwise a protein note if needed. */
export function swapDayNote(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): string | null {
  if (!day.meals.some((meal) => meal.mealId !== meal.originalMealId)) return null;
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  const totals = day.meals.reduce(
    (sum, meal) => {
      const food = getMeal(meal.mealId);
      const portion = portions[meal.slot].portion;
      return { kcal: sum.kcal + food.calories * portion, proteinG: sum.proteinG + food.proteinG * portion };
    },
    { kcal: 0, proteinG: 0 },
  );
  const kcalDelta = totals.kcal - calorieTarget;
  if (Math.abs(kcalDelta) > SWAP_DAY_KCAL_TOLERANCE) {
    const amount = Math.round(Math.abs(kcalDelta) / 10) * 10;
    return kcalDelta > 0
      ? `This swap puts today about ${amount} calories over your target.`
      : `This swap puts today about ${amount} calories under your target.`;
  }
  if (proteinFloorG > 0 && totals.proteinG + 1e-6 < proteinFloorG) {
    return `This swap puts today about ${Math.round(proteinFloorG - totals.proteinG)} g under your protein goal.`;
  }
  return null;
}

/**
 * Unswapped days keep the generated portions. After a swap, the chosen meal stays near 1×
 * and the other slots move only within natural portions.
 */
export function dayPortions(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): Record<MealSlot, SlotPortion> {
  const original = originalPortions(day, calorieTarget);
  const swapped = day.meals.some((meal) => meal.mealId !== meal.originalMealId);
  const chosen = swapped ? searchSwapPortions(day, original, calorieTarget, proteinFloorG) : original;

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
  const step = unit === "oz" ? 0.5 : unit === "g" || unit === "ml" ? 1 : 0.25;
  return Math.max(step, Math.round(scaled / step) * step);
}

/** `scale` is how many servings of a person's own recipe one planned portion holds. */
export function formatPortion(planned: number, scale = 1): string {
  const exact = planned * scale;
  if (scale === 1 && Math.abs(planned - 2) < 1e-6) return "2×";
  const portion = Math.max(0.25, Math.round(exact * 4) / 4);
  const about = Math.abs(portion - exact) > 0.01 ? "about " : "";
  const whole = Math.floor(portion);
  const frac = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[portion - whole] ?? "";
  return `${about}${whole || ""}${frac} ${portion <= 1 ? "serving" : "servings"}`;
}

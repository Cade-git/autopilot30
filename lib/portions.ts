import { CALORIE_FLOOR } from "./calc";
import { getFastFood } from "./data/fastFood";
import { getMeal } from "./plan";
import type { DailyPlan, Ingredient, MealSlot } from "./types";

/** Portions move in quarter servings. */
const STEP = 0.25;

/** Swap matching already uses ±75 kcal; every planned day should land inside that band. */
export const SWAP_DAY_KCAL_TOLERANCE = 75;

/**
 * The least a planned day may hold: 75 under the target, but never under the safety floor. A target from 1,600 up is
 * kept above the men's floor for everybody when nobody says whose floor it is.
 */
export function lowestDayKcal(calorieTarget: number, floorKcal?: number): number {
  const floors = (floorKcal === undefined ? Object.values(CALORIE_FLOOR) : [floorKcal]).filter((floor) => floor <= calorieTarget);
  return Math.max(calorieTarget - SWAP_DAY_KCAL_TOLERANCE, ...floors);
}

/** A calorie under the safety floor is worse than any number a day could be over. */
const UNDER_FLOOR = 100;

/** How far a day is outside the calories it may hold. 0 inside. */
export function outsideBand(kcal: number, calorieTarget: number, floorKcal?: number): number {
  const lowest = lowestDayKcal(calorieTarget, floorKcal);
  const isFloor = lowest > calorieTarget - SWAP_DAY_KCAL_TOLERANCE;
  return Math.max(0, kcal - calorieTarget - SWAP_DAY_KCAL_TOLERANCE, (lowest - kcal) * (isFloor ? UNDER_FLOOR : 1));
}

/** How many quarter servings a meal may move when a smaller change can't bring the day inside its calories. */
export const WIDEST_REACH = 4;

interface Row {
  slot: MealSlot;
  kcal: number;
  portion: number;
}

/**
 * One last quarter serving of a big dish can be more than 75 kcal too much. Then a few meals trade a quarter serving:
 * as few as possible, and still never below the target.
 */
function trimOvershoot(rows: Row[], calorieTarget: number): void {
  const total = rows.reduce((sum, r) => sum + r.kcal * r.portion, 0);
  if (total - calorieTarget <= SWAP_DAY_KCAL_TOLERANCE) return;
  let best: { steps: number[]; moved: number; over: number } | null = null;
  const walk = (steps: number[], over: number, moved: number, reach: number) => {
    const row = rows[steps.length];
    if (!row) {
      if (over < 0 || over > SWAP_DAY_KCAL_TOLERANCE) return;
      if (!best || moved < best.moved || (moved === best.moved && over < best.over)) best = { steps, moved, over };
      return;
    }
    for (let step = -reach; step <= reach; step++) {
      if (step < 0 && row.portion + step * STEP < 0.5) continue;
      walk([...steps, step], over + step * STEP * row.kcal, moved + Math.abs(step), reach);
    }
  };
  for (let reach = 1; reach <= WIDEST_REACH && !best; reach++) walk([], total - calorieTarget, 0, reach);
  if (best) (best as { steps: number[] }).steps.forEach((step, i) => { rows[i].portion += step * STEP; });
}

/**
 * Servings of each generated meal so the day lands on the calorie target or just above
 * it. Never below: the target already includes the 1,350 / 1,600 kcal safety floor.
 */
function originalPortions(day: DailyPlan, calorieTarget: number): Map<MealSlot, number> {
  const rows: Row[] = day.meals.map((m) => ({ slot: m.slot, kcal: getMeal(m.originalMealId).calories, portion: 0 }));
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
  trimOvershoot(rows, calorieTarget);
  return new Map(rows.map((r) => [r.slot, r.portion]));
}

export interface SlotPortion {
  /** Servings of the current meal. */
  portion: number;
  /** For a fast-food order: how far it falls short of what this slot was meant to supply. */
  shortfallKcal: number;
}

/** The nearest quarter serving of a meal to a number of calories. Half a serving is the least we call a meal. */
export function portionFor(meal: { calories: number }, budgetKcal: number): number {
  return Math.min(6, Math.max(0.5, Math.round(budgetKcal / meal.calories / STEP) * STEP));
}

/** What a slot is meant to supply on this day. */
export function slotBudget(day: DailyPlan, slot: MealSlot, calorieTarget: number): number {
  const planned = day.meals.find((m) => m.slot === slot)!;
  if (planned.portion !== undefined) return planned.portion * getMeal(planned.mealId).calories;
  return originalPortions(day, calorieTarget).get(slot)! * getMeal(planned.originalMealId).calories;
}

const swappedSlots = (day: DailyPlan) => day.meals.filter((meal) => meal.mealId !== meal.originalMealId && !meal.fastFoodOrderId);

/**
 * After a swap the new meal is sized to what its slot was meant to supply, and the others move a quarter serving, or
 * more only when that isn't enough, so the day still lands on its calories. Protein breaks ties.
 */
function balanceSwap(day: DailyPlan, original: Map<MealSlot, number>, calorieTarget: number, proteinFloorG: number): Map<MealSlot, number> {
  const rows = day.meals.map((m) => {
    const meal = getMeal(m.mealId);
    const base = m.mealId === m.originalMealId || m.fastFoodOrderId ? original.get(m.slot)! : portionFor(meal, original.get(m.slot)! * getMeal(m.originalMealId).calories);
    return { slot: m.slot, meal, base, fixed: !!m.fastFoodOrderId };
  });
  let best: { chosen: number[]; score: number[] } | null = null;
  let options: number[][] = [];
  const walk = (chosen: number[]) => {
    if (chosen.length < rows.length) {
      for (const portion of options[chosen.length]) walk([...chosen, portion]);
      return;
    }
    const kcal = rows.reduce((sum, r, i) => sum + r.meal.calories * chosen[i], 0);
    const protein = rows.reduce((sum, r, i) => sum + r.meal.proteinG * chosen[i], 0);
    const gap = Math.abs(kcal - calorieTarget);
    const outside = outsideBand(kcal, calorieTarget);
    const moved = rows.filter((r, i) => chosen[i] !== r.base).length;
    const short = Math.max(0, proteinFloorG - protein);
    const score = [outside, Math.round(short), moved, gap];
    const better = !best || score.reduce((d, x, i) => d || x - best!.score[i], 0) < 0;
    if (better) best = { chosen, score };
  };
  for (let reach = 1; reach <= WIDEST_REACH && (!best || (best as { score: number[] }).score[0] > 0); reach++) {
    const steps = Array.from({ length: reach }, (_, i) => (i + 1) * STEP);
    options = rows.map((r) => (r.fixed ? [r.base] : [r.base, ...steps.flatMap((step) => [r.base - step, r.base + step])].filter((x) => x >= Math.min(r.base, 0.5))));
    walk([]);
  }
  return new Map(rows.map((r, i) => [r.slot, best!.chosen[i]]));
}

/** True when some allowed swap portion set can land inside the calorie band. */
export function swapScaleFeasible(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): boolean {
  if (!swappedSlots(day).length) return true;
  const original = originalPortions(day, calorieTarget);
  const chosen = balanceSwap(day, original, calorieTarget, proteinFloorG);
  const kcal = day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * chosen.get(m.slot)!, 0);
  return Math.abs(kcal - calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE + 1e-6;
}

/** Calorie note only when no allowed combination fits the band; otherwise a protein note if needed. */
export function swapDayNote(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): string | null {
  // A day with something eaten off plan has its own note.
  if (day.meals.some((meal) => meal.portion !== undefined) || !day.meals.some((meal) => meal.mealId !== meal.originalMealId)) return null;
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
  const shortG = Math.round(proteinFloorG - totals.proteinG);
  if (proteinFloorG > 0 && shortG >= 1) {
    return `This swap puts today about ${shortG} g under your protein goal.`;
  }
  return null;
}

/**
 * Unswapped days keep the generated portions. After a swap the day is balanced again. A day that was resized after
 * eating off plan (lib/rebalance.ts) keeps the portions it was given.
 */
export function dayPortions(day: DailyPlan, calorieTarget: number, proteinFloorG = 0): Record<MealSlot, SlotPortion> {
  const original = originalPortions(day, calorieTarget);
  const swapped = day.meals.some((meal) => meal.mealId !== meal.originalMealId);
  const resized = day.meals.some((meal) => meal.portion !== undefined);
  const planned = swapped ? balanceSwap(day, original, calorieTarget, proteinFloorG) : original;
  const chosen = resized ? new Map(day.meals.map((meal) => [meal.slot, meal.portion ?? planned.get(meal.slot)!])) : planned;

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

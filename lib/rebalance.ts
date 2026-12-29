import { getFastFood } from "./data/library";
import { mealLikeScore } from "./logic/foodPrefs";
import { mealsForSlot, type PoolProfile } from "./mealPool";
import { getMeal } from "./plan";
import { dayPortions, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

/**
 * Somebody ate something else. The meals still to come today are resized, and made lighter when that isn't enough, so
 * the day stays within its calories. Protein is a goal: it decides between two choices, never adds food. A day that is
 * already over stays over: nothing is taken off tomorrow, and no meal is ever left out.
 */

const STEP = 0.25;
/** Less than this of a cooked meal is a scrap. A lighter meal reads better. */
const SMALLEST = 0.75;

export interface RebalanceContext {
  calorieTarget: number;
  proteinFloorG: number;
  /** Eaten besides the plan. */
  extraKcal?: number;
  profile: PoolProfile;
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
}

const plateKcal = (m: PlannedMeal, portion: number) => (m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.calories : undefined) ?? getMeal(m.mealId).calories * portion;

/** Portions for the open meals: as close under `remaining` as quarter servings allow. */
function sizeMeals(meals: Meal[], shares: number[], remaining: number, most: number[]): number[] {
  const options = meals.map((meal, i) => {
    const ideal = (remaining * shares[i]) / meal.calories;
    const near = Math.floor(ideal / STEP) * STEP;
    return [near - STEP, near, near + STEP, near + 2 * STEP].map((x) => Math.min(most[i], Math.max(SMALLEST, x))).filter((x, n, all) => all.indexOf(x) === n);
  });
  let best = options.map((o) => Math.min(...o));
  let bestScore = -Infinity;
  const walk = (chosen: number[]) => {
    if (chosen.length < meals.length) return options[chosen.length].forEach((x) => walk([...chosen, x]));
    const kcal = meals.reduce((sum, meal, i) => sum + meal.calories * chosen[i], 0);
    if (kcal > remaining) return;
    const uneven = meals.reduce((sum, meal, i) => sum + Math.abs(meal.calories * chosen[i] - remaining * shares[i]), 0);
    const score = kcal - 0.2 * uneven;
    if (score > bestScore) [best, bestScore] = [chosen, score];
  };
  walk([]);
  return best;
}

/** The day with `slot` replaced by what was eaten and every meal given a fixed portion. */
export function rebalanceDay(day: DailyPlan, slot: MealSlot, patch: Partial<PlannedMeal>, ctx: RebalanceContext): DailyPlan {
  const before = dayPortions(day, ctx.calorieTarget, ctx.proteinFloorG);
  const meals: PlannedMeal[] = day.meals.map((m) => {
    if (m.slot !== slot) return { ...m, portion: before[m.slot].portion };
    const next = { ...m, ...patch };
    // One serving of a recipe that wasn't planned.
    return { ...next, portion: next.mealId === m.mealId ? before[m.slot].portion : 1 };
  });
  const isOpen = (m: PlannedMeal) => !m.eaten && !m.fastFoodOrderId && m.slot !== slot;
  const spent = meals.filter((m) => !isOpen(m)).reduce((sum, m) => sum + plateKcal(m, m.portion!), ctx.extraKcal ?? 0);
  const open = meals.filter(isOpen);
  if (!open.length) return { ...day, meals };
  const remaining = Math.max(0, ctx.calorieTarget - spent);
  const planned = open.map((m) => getMeal(m.mealId).calories * m.portion!);
  const total = planned.reduce((sum, kcal) => sum + kcal, 0);
  const shares = planned.map((kcal) => kcal / total);

  const taken = new Set(meals.map((m) => m.mealId));
  const plates = open.map((m, i) => {
    const current = getMeal(m.mealId);
    const budget = remaining * shares[i];
    if (current.calories * SMALLEST <= budget) return current;
    // Too big even as a small plate: a lighter meal they like, with the most protein.
    const pool = mealsForSlot(m.slot, ctx.profile, ctx.foodDislikes).filter((meal) => !taken.has(meal.id));
    const fits = pool.filter((meal) => meal.calories * SMALLEST <= budget);
    const score = (meal: Meal) => Math.min(budget, meal.calories) / Math.max(1, budget) + (2 * meal.proteinG) / meal.calories + 0.2 * mealLikeScore(meal, ctx.foodLikes);
    const pick = fits.length
      ? fits.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0]
      : [current, ...pool].sort((a, b) => a.calories - b.calories || a.id.localeCompare(b.id))[0];
    taken.add(pick.id);
    return pick;
  });
  const sizes = sizeMeals(plates, shares, remaining, open.map((m, i) => Math.max(SMALLEST, Math.round((planned[i] * 1.4) / plates[i].calories / STEP) * STEP)));
  return {
    ...day,
    meals: meals.map((m) => {
      const i = open.indexOf(m);
      if (i < 0) return m;
      const mealId = plates[i].id;
      return { ...m, mealId, portion: sizes[i], swapCount: m.swapCount + (mealId === m.mealId ? 0 : 1) };
    }),
  };
}

/** Calories of the whole day as it now stands. */
export function dayKcal(day: DailyPlan, calorieTarget: number, extraKcal = 0): number {
  const portions = dayPortions(day, calorieTarget);
  return day.meals.reduce((sum, m) => sum + plateKcal(m, portions[m.slot].portion), extraKcal);
}

/** Said once, calmly. Null when the day fits. */
export function offPlanNote(day: DailyPlan, calorieTarget: number, extraKcal = 0): string | null {
  if (!day.meals.some((m) => m.portion !== undefined)) return null;
  const over = dayKcal(day, calorieTarget, extraKcal) - calorieTarget;
  if (over > SWAP_DAY_KCAL_TOLERANCE) return "Today will land a bit over, and that's fine. Eat your next meal as planned. Tomorrow is back to normal.";
  return "We resized the rest of today to fit what you ate.";
}

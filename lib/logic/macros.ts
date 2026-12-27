import { getFastFood } from "../data/fastFood";
import { sumLoggedFoods } from "./loggedFood";
import { getMeal } from "../plan";
import { dayPortions } from "../portions";
import type { DailyLog, DailyPlan, Meal } from "../types";

/** Daily totals derived from planned meals and serving sizes. */
export interface MacroTotals {
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export const EMPTY_MACROS: MacroTotals = { calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0 };

const add = (sum: MacroTotals, next: MacroTotals): MacroTotals => ({
  calories: sum.calories + next.calories,
  proteinG: sum.proteinG + next.proteinG,
  carbs: sum.carbs + next.carbs,
  fat: sum.fat + next.fat,
  fiber: sum.fiber + next.fiber,
});

/** Macros for one library meal at the given serving multiplier. */
export function scaleMealMacros(meal: Meal, portion: number): MacroTotals {
  return {
    calories: meal.calories * portion,
    proteinG: meal.proteinG * portion,
    carbs: meal.carbs * portion,
    fat: meal.fat * portion,
    fiber: meal.fiber * portion,
  };
}

function mealMacros(mealId: string, portion: number, fastFoodOrderId?: string): MacroTotals {
  const order = fastFoodOrderId ? getFastFood(fastFoodOrderId) : undefined;
  if (order) {
    // Fast-food orders only publish calories and protein.
    return { calories: order.calories, proteinG: order.proteinG, carbs: 0, fat: 0, fiber: 0 };
  }
  return scaleMealMacros(getMeal(mealId), portion);
}

function sumDay(day: DailyPlan, eatenOnly: boolean, foods: DailyLog["extraFoods"], portions: ReturnType<typeof dayPortions>): MacroTotals {
  return day.meals.reduce((sum, planned) => {
    if (eatenOnly && !planned.eaten) return sum;
    if (foods?.some((f) => f.offPlan?.slot === planned.slot)) return sum; // ate out instead
    return add(sum, mealMacros(planned.mealId, portions[planned.slot].portion, planned.fastFoodOrderId));
  }, EMPTY_MACROS);
}

/**
 * Full planned-day totals, including serving/portion multipliers. After a meal eaten out the day was rebalanced
 * around everything logged, so then `foods` counts too.
 */
export function computeDayMacros(
  day: DailyPlan,
  calorieTarget: number,
  foods?: DailyLog["extraFoods"],
  portions = dayPortions(day, calorieTarget, foods),
): MacroTotals {
  return add(sumDay(day, false, foods, portions), foods?.some((f) => f.offPlan) ? sumLoggedFoods(foods) : EMPTY_MACROS);
}

/** Totals for meals marked eaten on that day, including serving/portion multipliers. */
export function computeEatenMacros(day: DailyPlan, calorieTarget: number, extraFoods?: DailyLog["extraFoods"]): MacroTotals {
  return add(sumDay(day, true, extraFoods, dayPortions(day, calorieTarget, extraFoods)), extraFoods ? sumLoggedFoods(extraFoods) : EMPTY_MACROS);
}

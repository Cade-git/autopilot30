import { markBatches } from "./batch";
import { targetsOn } from "./checkin";
import { getFastFood } from "./data/library";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealLikeScore } from "./logic/foodPrefs";
import { mealsForSlot, proteinOf } from "./mealPool";
import { getMeal } from "./plan";
import { dayPortions, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { AppState, DailyPlan, Meal, PlannedMeal } from "./types";

function dayKcal(day: DailyPlan, calorieTarget: number, proteinFloorG: number): number {
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  return day.meals.reduce((sum, m) => sum + ((m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.calories : undefined) ?? getMeal(m.mealId).calories * portions[m.slot].portion), 0);
}

/**
 * Checks every meal still to come against "Quick meals only", also one that was swapped in or kept from an older plan.
 * A slow meal makes way for a quick one of about the same calories, with the same kind of protein when there is one.
 * Eaten meals, meals out and the person's own recipes stay.
 */
export function swapOutSlow(s: AppState, today: string): AppState {
  const { profile, targets } = s;
  if (!profile?.quickMeals || !targets) return s;
  const pools = new Map<string, Meal[]>();
  const poolFor = (slot: PlannedMeal["slot"]) => {
    if (!pools.has(slot)) pools.set(slot, mealsForSlot(slot, profile, s.foodDislikes));
    return pools.get(slot)!;
  };
  const isSlow = (m: PlannedMeal) => !m.eaten && !m.fastFoodOrderId && !isCustomRecipeId(m.mealId) && !poolFor(m.slot).some((meal) => meal.id === m.mealId);
  if (!s.plan.some((day) => day.date >= today && day.meals.some(isSlow))) return s;

  const plan = [...s.plan];
  plan.forEach((day: DailyPlan, i) => {
    if (day.date < today || !day.meals.some(isSlow)) return;
    const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets }, day.date);
    const portions = dayPortions(day, calorieTarget, proteinFloorG);
    const near = new Set([plan[i - 1], plan[i + 1]].flatMap((d) => d?.meals.map((m) => m.mealId) ?? []));
    const used = new Set(day.meals.map((m) => m.mealId));
    let next = day;
    for (const m of day.meals) {
        if (!isSlow(m)) continue;
        const old = getMeal(m.mealId);
        const kcal = old.calories * portions[m.slot].portion;
        const cost = (meal: Meal) => Math.abs(meal.calories - old.calories) + (proteinOf(meal) === proteinOf(old) ? 0 : 80) + (near.has(meal.id) ? 150 : 0)
          + 2 * Math.max(0, old.proteinG - meal.proteinG) - 20 * mealLikeScore(meal, s.foodLikes);
        const options = poolFor(m.slot).filter((meal) => !used.has(meal.id)).sort((a, b) => cost(a) - cost(b) || a.id.localeCompare(b.id));
        const before = next;
        const withMeal = (meal: Meal): DailyPlan => ({
          ...before,
          meals: before.meals.map((x) => (x.slot !== m.slot ? x : { ...x, mealId: meal.id, swapCount: x.swapCount + 1, ...(x.portion === undefined ? {} : { portion: Math.max(0.5, Math.round((kcal / meal.calories) * 4) / 4) }) })),
        });
        const off = (d: DailyPlan) => Math.abs(dayKcal(d, calorieTarget, proteinFloorG) - calorieTarget);
        const most = Math.max(SWAP_DAY_KCAL_TOLERANCE, off(before));
        const pick = options.find((meal) => off(withMeal(meal)) <= most) ?? options[0];
        if (!pick) continue;
        used.add(pick.id);
        next = withMeal(pick);
    }
    plan[i] = next;
  });
  return { ...s, plan: markBatches(plan), groceryChecks: {} };
}

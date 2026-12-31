import { isCooked, markBatches } from "./batch";
import { targetsOn } from "./checkin";
import { getFastFood } from "./data/library";
import { settlePlan } from "./kitchen";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealLikeScore } from "./logic/foodPrefs";
import { mealsForSlot, proteinOf } from "./mealPool";
import { getMeal } from "./plan";
import { dayPortions, portionFor, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { AppState, DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

function dayKcal(day: DailyPlan, calorieTarget: number, proteinFloorG: number): number {
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  return day.meals.reduce((sum, m) => sum + ((m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.calories : undefined) ?? getMeal(m.mealId).calories * portions[m.slot].portion), 0);
}

/**
 * Checks every meal still to come against "Quick meals only", also one that was swapped in or kept from an older plan.
 * A slow meal makes way for a quick one of about the same calories, with the same kind of protein when there is one.
 * What was eaten stays, because it is a record of what happened. So do meals out and the person's own recipes. The
 * planned meal behind "I ate something else" does change, or undoing that would bring the slow one back.
 */
export function swapOutSlow(s: AppState, today: string): AppState {
  const { profile, targets } = s;
  if (!profile?.quickMeals || !targets) return s;
  const pools = new Map<string, Meal[]>();
  const poolFor = (slot: MealSlot) => {
    if (!pools.has(slot)) pools.set(slot, mealsForSlot(slot, profile, s.foodDislikes));
    return pools.get(slot)!;
  };
  const isSlow = (m: PlannedMeal) => (!m.eaten || !!m.fastFoodOrderId) && !isCustomRecipeId(m.mealId) && !poolFor(m.slot).some((meal) => meal.id === m.mealId);

  /** The day with the slow meals of these slots traded for quick ones. */
  const quicken = (day: DailyPlan, near: ReadonlySet<string>, slots?: ReadonlySet<MealSlot>): DailyPlan => {
    // A lunch that is cooked already only has to be reheated.
    const slow = day.meals.filter((m) => isSlow(m) && !isCooked(s.plan, s.cooked, day.dayNumber, m) && (!slots || slots.has(m.slot)));
    if (!slow.length) return day;
    const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets }, day.date);
    const portions = dayPortions(day, calorieTarget, proteinFloorG);
    const used = new Set(day.meals.map((m) => m.mealId));
    const off = (d: DailyPlan) => Math.abs(dayKcal(d, calorieTarget, proteinFloorG) - calorieTarget);
    let next = day;
    for (const m of slow) {
      const old = getMeal(m.mealId);
      const kcal = old.calories * portions[m.slot].portion;
      const cost = (meal: Meal) => Math.abs(meal.calories - old.calories) + (proteinOf(meal) === proteinOf(old) ? 0 : 80) + (near.has(meal.id) ? 150 : 0)
        + 2 * Math.max(0, old.proteinG - meal.proteinG) - 20 * mealLikeScore(meal, s.foodLikes);
      const options = poolFor(m.slot).filter((meal) => !used.has(meal.id)).sort((a, b) => cost(a) - cost(b) || a.id.localeCompare(b.id));
      const before = next;
      const withMeal = (meal: Meal): DailyPlan => ({
        ...before,
        meals: before.meals.map((x) => (x.slot !== m.slot ? x : { ...x, mealId: meal.id, swapCount: x.swapCount + 1, ...(x.portion === undefined ? {} : { portion: portionFor(meal, kcal) }) })),
      });
      const most = Math.max(SWAP_DAY_KCAL_TOLERANCE, off(before));
      const pick = options.find((meal) => off(withMeal(meal)) <= most) ?? options[0];
      if (!pick) continue;
      used.add(pick.id);
      next = withMeal(pick);
    }
    return next;
  };

  const plan = [...s.plan];
  plan.forEach((day, i) => {
    if (day.date >= today) plan[i] = quicken(day, new Set([plan[i - 1], plan[i + 1]].flatMap((d) => d?.meals.map((m) => m.mealId) ?? [])));
  });
  const offPlan = Object.fromEntries(Object.entries(s.offPlan ?? {}).map(([date, saved]) => {
    // A meal of that day they really ate comes back as it was.
    const before = date < today ? saved.before : quicken(saved.before, new Set(), new Set(saved.eats.map((eat) => eat.slot)));
    return [date, before === saved.before ? saved : { ...saved, before }];
  }));
  const planChanged = plan.some((day, i) => day !== s.plan[i]);
  const savedChanged = Object.entries(offPlan).some(([date, saved]) => saved !== s.offPlan![date]);
  if (!planChanged && !savedChanged) return settlePlan(s, today);
  return settlePlan({ ...s, ...(planChanged ? { plan: markBatches(plan, s.cooked), groceryChecks: {} } : {}), ...(savedChanged ? { offPlan } : {}) }, today);
}

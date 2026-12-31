import { markBatches } from "./batch";
import { STAPLES } from "./data/staples";
import { buildPersonalizedPlan } from "./demoPlan";
import { settlePlan } from "./kitchen";
import { dislikesIn, mealIsPlannable } from "./logic/foodPrefs";
import { isMuchSlower } from "./mealTime";
import { getMeal, mealExists, mealsForPlan, passesDietFilter } from "./plan";
import { portionFor } from "./portions";
import type { AppState, PlannedMeal } from "./types";

/** The dislikes a planned meal goes against. None once it is eaten, or when they are eating out instead. */
export function dislikesOnPlate(planned: PlannedMeal, foodDislikes: readonly string[] | undefined): string[] {
  if (planned.eaten || planned.fastFoodOrderId || !mealExists(planned.mealId)) return [];
  return dislikesIn(getMeal(planned.mealId), foodDislikes);
}

/** False when the dislikes rule out every meal we have, so there is nothing to swap to. */
export function hasSomethingToPlan(state: Pick<AppState, "profile" | "customRecipes" | "foodDislikes">): boolean {
  const diet = state.profile?.dietPreference;
  return !!diet && [...mealsForPlan(state.customRecipes), ...STAPLES]
    .some((meal) => passesDietFilter(meal, diet) && mealIsPlannable(meal, state.foodDislikes));
}

/**
 * Takes disliked meals out of today and the days ahead, one for one, without a new plan. For when a new plan could
 * not be made (offline, the monthly limit). Eaten meals, past days and everything else stay exactly as they are.
 * With nothing to swap to, the meals stay and the screens mark them.
 */
export function swapOutDisliked(state: AppState, today: string): AppState {
  const { profile, foodDislikes } = state;
  const stuck = (planned: PlannedMeal) => dislikesOnPlate(planned, foodDislikes).length > 0;
  if (!profile || !state.plan.some((day) => day.date >= today && day.meals.some(stuck))) return state;
  const { plan: fresh } = buildPersonalizedPlan(profile, state);
  if (!fresh.length) return state;
  return settlePlan({
    ...state,
    groceryChecks: {},
    plan: markBatches(state.plan.map((day, i) => {
      if (day.date < today || !day.meals.some(stuck)) return day;
      const used = new Set(day.meals.filter((m) => !stuck(m)).map((m) => m.mealId));
      return {
        ...day,
        meals: day.meals.map((planned) => {
          if (!stuck(planned)) return planned;
          // The same slot of this day in a fresh plan, or of a later day when that meal is already on today's plate.
          const options = fresh.map((_, n) => fresh[(i + n) % fresh.length].meals.find((m) => m.slot === planned.slot)?.mealId).filter((id) => id !== undefined);
          const free = options.filter((id) => !used.has(id));
          const mealId = free.find((id) => !isMuchSlower(getMeal(id), getMeal(planned.mealId))) ?? free[0] ?? options[0];
          if (!mealId) return planned;
          used.add(mealId);
          return { ...planned, mealId, swapCount: planned.swapCount + 1, ...(planned.portion === undefined ? {} : { portion: portionFor(getMeal(mealId), planned.portion * getMeal(planned.mealId).calories) }) };
        }),
      };
    }), state.cooked),
  }, today);
}

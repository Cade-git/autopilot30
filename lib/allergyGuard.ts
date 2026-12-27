import { allergyReasons, hasAllergies, isSafeMeal } from "./logic/allergens";
import { fitOf } from "./logic/personal";
import { getMeal, mealExists, mealsForPlan, passesDietFilter, fitsSlot } from "./plan";
import { mealAllowedByPrefs } from "./logic/foodPrefs";
import { fitWeight } from "./mealFit";
import type { AppState, DailyPlan, Meal, PlannedMeal } from "./types";

const newPlanId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `plan-${Date.now()}`);

/**
 * Saved meals belong to a plan and a slot. When a day loses a slot the plan needs a new id, because the account
 * can't drop one meal out of a plan it already has. Everything logged goes along.
 */
export function planIdFor(state: Pick<AppState, "planId" | "plan">, plan: readonly DailyPlan[]): string {
  if (!state.planId) return newPlanId();
  const lost = state.plan.some((old, i) => old.meals.some((m) => !plan[i]?.meals.some((n) => n.slot === m.slot)));
  return lost ? newPlanId() : state.planId;
}

/**
 * The last line of defence for allergies. However a meal got into the plan (another device, an undo, an older
 * plan), one that is not safe is replaced from today on. Meals already eaten stay in the history.
 */
export function keepAllergensOut(state: AppState, today: string): AppState {
  const allergy = state.personal;
  if (!hasAllergies(allergy) || !state.profile || !state.plan.length) return state;
  const bad = (m: PlannedMeal) => !m.eaten && (!!m.fastFoodOrderId || (mealExists(m.mealId) && !isSafeMeal(getMeal(m.mealId), allergy)));
  if (!state.plan.some((d) => d.date >= today && d.meals.some(bad))) return state;

  const diet = state.profile.dietPreference;
  const fit = fitOf(allergy, today);
  const safe = mealsForPlan(state.customRecipes).filter((m) => passesDietFilter(m, diet) && isSafeMeal(m, allergy));
  const uses = new Map<string, number>();
  const plan = state.plan.map((day) => {
    if (day.date < today || !day.meals.some(bad)) return day;
    const meals: PlannedMeal[] = [];
    for (const planned of day.meals) {
      if (!bad(planned)) { meals.push(planned); continue; }
      const { fastFoodOrderId: _order, ...kept } = planned;
      if (isSafeMeal(getMeal(planned.mealId), allergy)) { meals.push(kept); continue; }
      const kcal = getMeal(planned.mealId).calories;
      const taken = (m: Meal) => day.meals.some((p) => p.mealId === m.id) || meals.some((p) => p.mealId === m.id);
      const score = (m: Meal) =>
        (uses.get(m.id) ?? 0) * 60 + Math.abs(m.calories - kcal) / fitWeight(m, fit) + (mealAllowedByPrefs(m, state.foodDislikes) ? 0 : 10_000);
      const best = (pool: Meal[]) => pool.filter((m) => !taken(m)).sort((a, b) => score(a) - score(b) || a.id.localeCompare(b.id))[0];
      // A safe breakfast for dinner beats a day with nothing in it.
      const last = !meals.length && planned === day.meals.at(-1);
      const next = best(safe.filter((m) => fitsSlot(m, planned.slot))) ?? (last ? best(safe) : undefined);
      if (!next) continue; // Nothing safe: the slot is left out rather than filled with an allergen.
      uses.set(next.id, (uses.get(next.id) ?? 0) + 1);
      meals.push({ slot: planned.slot, mealId: next.id, originalMealId: next.id, swapCount: planned.swapCount, eaten: false });
    }
    return { ...day, meals };
  });
  return { ...state, plan, planId: planIdFor(state, plan) };
}

/** Why a meal can't be used, or null when it can. */
export const blockedBy = (state: Pick<AppState, "personal">, meal: Meal): string | null => allergyReasons(meal, state.personal)[0] ?? null;

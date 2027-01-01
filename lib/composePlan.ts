import { markBatches } from "./batch";
import type { CustomRecipe } from "./logic/customRecipes";
import { settlePlan } from "./kitchen";
import { fitRecipes, placeRecipes, recipesForPlan, type RecipePlan } from "./logic/recipePlan";
import { MEALS } from "./data/meals";
import { mealIsPlannable } from "./logic/foodPrefs";
import { isMuchSlower } from "./mealTime";
import { fitsSlot, generatePlan, getMeal, listSwapOptions, passesDietFilter, recentMealIds, setCustomMeals } from "./plan";
import type { PlanPrefs } from "./planner";
import { portionFor } from "./portions";
import { fitCalories, raiseProtein } from "./protein";
import type { AppState, DailyPlan, Meal, Targets } from "./types";

export interface ComposePrefs extends Pick<PlanPrefs, "taste" | "away" | "kept"> {
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
  customRecipes?: readonly CustomRecipe[];
  recipePlan?: RecipePlan;
}

/** The one way a plan is made, on the phone and on the server: library meals, then the person's recipes, then protein. */
export function composePlan(profile: Parameters<typeof generatePlan>[0] & Parameters<typeof raiseProtein>[1], targets: Targets, prefs: ComposePrefs): { plan: DailyPlan[]; customRecipes: CustomRecipe[] } {
  const favoriteMealIds = prefs.favoriteMealIds ?? [];
  const foodDislikes = prefs.foodDislikes ?? [];
  const foodLikes = prefs.foodLikes ?? [];
  const customRecipes = fitRecipes(prefs.customRecipes, targets);
  setCustomMeals(customRecipes);
  const library = generatePlan(profile, undefined, favoriteMealIds, { favoriteMealIds, foodDislikes, foodLikes, taste: prefs.taste, away: prefs.away, kept: prefs.kept });
  const recipePlan = prefs.recipePlan ?? { mode: "off" };
  const placed = placeRecipes(library, recipesForPlan(customRecipes, profile.dietPreference, foodDislikes), recipePlan);
  // A recipe of their own on either half ends that pair.
  const raised = raiseProtein(markBatches(placed), profile, targets, favoriteMealIds, foodDislikes, foodLikes, prefs.taste);
  return { plan: markBatches(fitCalories(raised, profile, targets, favoriteMealIds, foodDislikes, foodLikes, prefs.taste)), customRecipes };
}

/**
 * Deletes a recipe. Days that already had it keep their meal, so a hidden copy stays for as long as the plan shows it:
 * without one, what was eaten would change its name and calories.
 */
export function removeRecipe(state: AppState, id: string, today: string): AppState {
  const next = replaceMeal(state, id, today);
  const shown = new Set(next.plan.flatMap((day) => day.meals.flatMap((m) => [m.mealId, m.originalMealId])));
  const gone = (state.customRecipes ?? []).filter((r) => r.id === id);
  return {
    ...next,
    customRecipes: (state.customRecipes ?? []).filter((r) => r.id !== id),
    pastRecipes: [...gone, ...(state.pastRecipes ?? []).filter((r) => r.id !== id)].filter((r) => shown.has(r.id)),
  };
}

/** Takes a deleted recipe off the days still to come, with a similar EasyLean meal in its place. */
export function replaceMeal(state: AppState, id: string, today: string): AppState {
  const { profile } = state;
  if (!profile || !state.plan.some((d) => d.meals.some((m) => m.mealId === id))) return state;
  const plan = [...state.plan];
  plan.forEach((day, i) => {
    if (day.date < today) return;
    for (const meal of day.meals) {
      if (meal.mealId !== id || meal.eaten) continue;
      const taken = new Set(plan[i].meals.map((m) => m.mealId));
      const near = () => MEALS.filter((m) => fitsSlot(m, meal.slot) && passesDietFilter(m, profile.dietPreference, meal.slot) && mealIsPlannable(m, state.foodDislikes) && !taken.has(m.id))
        .sort((a, b) => Math.abs(a.calories - getMeal(id).calories) - Math.abs(b.calories - getMeal(id).calories))[0];
      const uses = (m: Meal) => plan.reduce((sum, d) => sum + Number(d.meals.some((x) => x.mealId === m.id)), 0);
      const swap = listSwapOptions(plan[i], meal.slot, profile, MEALS, {
        recentMealIds: recentMealIds(plan, day.dayNumber), favoriteMealIds: state.favoriteMealIds, foodDislikes: state.foodDislikes, foodLikes: state.foodLikes, taste: state.taste,
        // About as quick to cook, then whatever the month has least of.
      }).sort((a, b) => Number(isMuchSlower(a, getMeal(id))) - Number(isMuchSlower(b, getMeal(id))) || uses(a) - uses(b))[0] ?? near();
      if (!swap) continue;
      plan[i] = { ...plan[i], meals: plan[i].meals.map((m) => (m.slot === meal.slot ? { ...m, mealId: swap.id, originalMealId: swap.id, ...(m.portion === undefined ? {} : { portion: portionFor(swap, m.portion * getMeal(id).calories) }) } : m)) };
    }
  });
  return settlePlan({ ...state, plan: markBatches(plan, state.cooked) }, today);
}

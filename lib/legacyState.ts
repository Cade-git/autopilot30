import { currentMealId, currentOrderId, isLegacyMealId, isLegacyOrderId } from "./data/legacyMeals";
import { fromSavedDiet, isEatingStyle } from "./eatingStyle";
import type { Entries } from "./sync";

/**
 * Brings plans, favorites and settings saved before the meal library moved to the database up to date. It runs on what
 * a phone stored and on what an account sends, before anything checks them, so nobody loses a plan or a logged day.
 * Running it twice changes nothing.
 */
type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const mealId = (id: unknown) => (typeof id === "string" ? currentMealId(id) : id);

export function upgradeMeal<T>(meal: T): T {
  if (!isRecord(meal)) return meal;
  const old = [meal.mealId, meal.originalMealId].some((id) => typeof id === "string" && isLegacyMealId(id)) ||
    (typeof meal.fastFoodOrderId === "string" && isLegacyOrderId(meal.fastFoodOrderId));
  if (!old) return meal;
  return {
    ...meal,
    mealId: mealId(meal.mealId),
    originalMealId: mealId(meal.originalMealId),
    ...(typeof meal.fastFoodOrderId === "string" ? { fastFoodOrderId: currentOrderId(meal.fastFoodOrderId) } : {}),
  } as T;
}

export const upgradeFavorites = (ids: unknown): unknown => (Array.isArray(ids) ? [...new Set(ids.map(mealId))] : ids);

const PORK = "pork";
export function withPorkDisliked(list: unknown): string[] {
  const terms = Array.isArray(list) ? (list as string[]) : [];
  return terms.some((term) => typeof term === "string" && term.trim().toLowerCase() === PORK) ? terms : [...terms, PORK];
}

/** `state` is parsed JSON that nobody has checked yet. */
export function upgradeSavedState(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const next: Rec = { ...state };
  if (Array.isArray(state.plan)) {
    let changed = false;
    next.plan = state.plan.map((day) => {
      if (!isRecord(day) || !Array.isArray(day.meals)) return day;
      const meals = day.meals.map((meal) => {
        const upgraded = upgradeMeal(meal);
        changed ||= upgraded !== meal;
        return upgraded;
      });
      return { ...day, meals };
    });
    // The checks belonged to the old ingredients.
    if (changed) next.groceryChecks = {};
  }
  next.favoriteMealIds = upgradeFavorites(state.favoriteMealIds);
  const { profile } = state;
  if (isRecord(profile) && profile.dietPreference != null && !isEatingStyle(profile.dietPreference)) {
    const { style, dislikesPork, quickMeals } = fromSavedDiet(profile.dietPreference);
    next.profile = { ...profile, dietPreference: style, ...(quickMeals ? { quickMeals: true } : {}) };
    if (dislikesPork) next.foodDislikes = withPorkDisliked(state.foodDislikes);
  }
  if (next.favoriteMealIds === undefined) delete next.favoriteMealIds;
  return next;
}

/** The same for one synced value. The diet itself is read in fromEntries, together with the newer settings beside it. */
export function upgradeEntry(key: string, value: Entries[string]): Entries[string] {
  if (key.startsWith("meal:")) return upgradeMeal(value);
  return key === "favorites" ? upgradeFavorites(value) : value;
}

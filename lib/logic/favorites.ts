import { MEALS } from "../data/meals";

const MEAL_IDS = new Set(MEALS.map((m) => m.id));

/** Keep known meal IDs, unique, in the order they were favorited. */
export function normalizeFavoriteMealIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || !MEAL_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function isFavoriteMeal(favoriteMealIds: readonly string[] | undefined, mealId: string): boolean {
  return !!favoriteMealIds?.includes(mealId);
}

/** Add or remove a meal from the favorites list. Unknown IDs are ignored. */
export function toggleFavoriteMealIds(favoriteMealIds: readonly string[] | undefined, mealId: string): string[] {
  const current = normalizeFavoriteMealIds(favoriteMealIds ?? []);
  if (!MEAL_IDS.has(mealId)) return current;
  return current.includes(mealId) ? current.filter((id) => id !== mealId) : [...current, mealId];
}

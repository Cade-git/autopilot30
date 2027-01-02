import { currentMealId } from "../data/legacyMeals";
import { libraryLoaded, libraryMeal } from "../data/library";

/** Before the library has arrived nobody can say which ids exist, so none are thrown away. */
const known = (id: string) => (libraryLoaded() ? !!libraryMeal(id) : id.length <= 60);

/** Keep known meal IDs, unique, in the order they were favorited. */
export function normalizeFavoriteMealIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const id = currentMealId(raw);
    if (!known(id) || seen.has(id)) continue;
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
  const wanted = currentMealId(mealId);
  if (!known(wanted)) return current;
  return current.includes(wanted) ? current.filter((id) => id !== wanted) : [...current, wanted];
}

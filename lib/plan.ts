import { voteOf, type Taste } from "./logic/taste";
import { clamp } from "./calc";
import { PLAN_DAYS } from "./config";
import { fromLibrary, libraryMeal } from "./data/library";
import { MEALS } from "./data/meals";
import { STAPLES } from "./data/staples";
import { daysBetween } from "./dates";
import { isMainSlot, suitsStyle } from "./eatingStyle";
import { customRecipesToMeals, isCustomRecipeId, type CustomRecipe } from "./logic/customRecipes";
import { mealIsPlannable, mealLikeScore } from "./logic/foodPrefs";
import { fitsSlot } from "./mealPool";
import { isMuchSlower } from "./mealTime";

export { generatePlan, type PlanPrefs } from "./planner";
export { fitsSlot };

/** Each matched like adds this many ranking points. */
export const LIKE_MATCH_BOOST = 3;
import type {
  DailyPlan,
  DietPreference,
  FastFoodOrder,
  Meal,
  MealSlot,
  UserProfile,
} from "./types";

const STAPLES_BY_ID = new Map(STAPLES.map((m) => [m.id, m]));
const CUSTOM_MEALS = new Map<string, Meal>();

/** Keep custom recipes resolvable by getMeal on the client and during plan rebuilds. */
export function setCustomMeals(recipes: readonly CustomRecipe[] | undefined, past: readonly CustomRecipe[] | undefined = []): void {
  CUSTOM_MEALS.clear();
  for (const meal of customRecipesToMeals(past)) CUSTOM_MEALS.set(meal.id, meal);
  for (const meal of customRecipesToMeals(recipes)) CUSTOM_MEALS.set(meal.id, meal);
}

export function mealsForPlan(customRecipes: readonly CustomRecipe[] | undefined = []): Meal[] {
  return [...MEALS, ...customRecipesToMeals(customRecipes)];
}

/** Stands in for a recipe that was deleted, or a meal that has not reached this device yet, so the plan still opens. */
const missing = (id: string): Meal => ({
  id, name: isCustomRecipeId(id) ? "Saved recipe" : "New meal", slot: "dinner", prepMinutes: 20, calories: 450, proteinG: 30, carbs: 45, fat: 15, fiber: 5, tags: [], ingredients: [], steps: [], emoji: "📝",
});

/** One per id, so screens see the same object each time. Forgotten when the library changes. */
const STAND_INS = fromLibrary(() => new Map<string, Meal>());

export function getMeal(id: string): Meal {
  const meal = libraryMeal(id) ?? STAPLES_BY_ID.get(id) ?? CUSTOM_MEALS.get(id);
  if (meal) return meal;
  const stand = STAND_INS();
  if (!stand.has(id)) stand.set(id, missing(id));
  return stand.get(id)!;
}

export function mealExists(id: string): boolean {
  return !!libraryMeal(id) || STAPLES_BY_ID.has(id) || CUSTOM_MEALS.has(id);
}

export const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export function slotsFor(mealsPerDay: 2 | 3): MealSlot[] {
  return mealsPerDay === 3 ? ["breakfast", "lunch", "dinner", "snack"] : ["lunch", "dinner", "snack"];
}

/** With a slot, somebody who eats meat isn't offered a meatless lunch or dinner. */
export function passesDietFilter(meal: Meal, diet: DietPreference, slot?: MealSlot): boolean {
  return isCustomRecipeId(meal.id) || suitsStyle(meal, diet, slot);
}

/** Dislikes are checked in lib/eatingOut.ts. */
export const fastFoodAllowed = (order: FastFoodOrder, diet: DietPreference): boolean => diet !== "vegetarian" || order.vegetarian;

export function currentDayNumber(startDate: string, today: string): number {
  if (!startDate || !today) return 1;
  const elapsed = daysBetween(startDate, today);
  if (!Number.isFinite(elapsed)) return 1;
  return clamp(elapsed + 1, 1, PLAN_DAYS);
}

export const isPlanFinished = (startDate: string, today: string) =>
  daysBetween(startDate, today) + 1 > PLAN_DAYS;

interface SwapContext {
  /** Meals planned in the previous 2 days; used only as a last resort. */
  recentMealIds?: ReadonlySet<string>;
  /** Meals already offered for this slot today. */
  offeredMealIds?: ReadonlySet<string>;
  /** Hearted meals rank first among otherwise compatible swaps. */
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
  taste?: Taste;
  /** What the slot is meant to supply. With it, a lighter or bigger meal fits too, at its own portion. */
  budgetKcal?: number;
}

/** Fits a budget at a normal plate, by quarter servings. */
function fitsPlate(meal: Meal, slot: MealSlot, budgetKcal: number): boolean {
  const portion = Math.round((budgetKcal / meal.calories) * 4) / 4;
  return portion >= (slot === "snack" ? 0.5 : 0.75) && portion <= 2.5 && Math.abs(portion * meal.calories - budgetKcal) <= 75;
}

function swapCandidates(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[],
  foodDislikes?: readonly string[],
  budgetKcal?: number,
): { current: Meal; pool: Meal[] } | null {
  const planned = day.meals.find((m) => m.slot === slot);
  if (!planned) return null;
  const current = getMeal(planned.mealId);
  const suits = allMeals.filter(
    (m) =>
      fitsSlot(m, slot) &&
      passesDietFilter(m, profile.dietPreference) &&
      m.id !== current.id &&
      !day.meals.some((pm) => pm.mealId === m.id),
  );
  // A meatless lunch or dinner for somebody who eats meat, only when their dislikes leave no other.
  const styled = suits.filter((m) => passesDietFilter(m, profile.dietPreference, slot));
  const dietSlot = styled.some((m) => mealIsPlannable(m, foodDislikes)) || !isMainSlot(slot) ? styled : suits;
  const within75 = (meals: Meal[]) => meals.filter((m) => (budgetKcal ? fitsPlate(m, slot, budgetKcal) : Math.abs(m.calories - current.calories) <= 75));
  const dislikeFree = (meals: Meal[]) => meals.filter((m) => mealIsPlannable(m, foodDislikes));
  const preferred = dislikeFree(within75(dietSlot));
  if (preferred.length) return { current, pool: preferred };
  // Nothing within ±75 kcal: the closest few they do like, never a food they asked us to leave out. When their dislikes
  // leave nothing for this slot, meals made for another one, because portions are sized to the day anyway.
  const anyAllowed = dislikeFree(dietSlot);
  const others = anyAllowed.length ? anyAllowed : dislikeFree(allMeals.filter((m) => m.id !== current.id && passesDietFilter(m, profile.dietPreference) && !day.meals.some((pm) => pm.mealId === m.id)));
  if (others.length) {
    const gap = (m: Meal) => Math.abs(m.calories - current.calories);
    return { current, pool: [...others].sort((a, b) => gap(a) - gap(b) || a.id.localeCompare(b.id)).slice(0, 3) };
  }
  // Nothing is left that they like. No swap is better than a food they asked us to leave out.
  return { current, pool: [] };
}

function rankSwapOptions(
  options: Meal[],
  current: Meal,
  { recentMealIds, favoriteMealIds, foodLikes, taste }: SwapContext,
): Meal[] {
  const favorites = new Set(favoriteMealIds);
  return [...options].sort(
    (a, b) =>
      Number(voteOf(taste, a.id) < 0) - Number(voteOf(taste, b.id) < 0) ||
      Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
      voteOf(taste, b.id) - voteOf(taste, a.id) ||
      LIKE_MATCH_BOOST * mealLikeScore(b, foodLikes) - LIKE_MATCH_BOOST * mealLikeScore(a, foodLikes) ||
      Number(recentMealIds?.has(a.id) ?? false) - Number(recentMealIds?.has(b.id) ?? false) ||
      Number(isMuchSlower(a, current)) - Number(isMuchSlower(b, current)) ||
      b.proteinG - a.proteinG ||
      Math.abs(a.calories - current.calories) - Math.abs(b.calories - current.calories) ||
      a.id.localeCompare(b.id),
  );
}

/** Compatible replacements for a slot, favorites first. */
export function listSwapOptions(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[] = MEALS,
  context: SwapContext = {},
): Meal[] {
  const found = swapCandidates(day, slot, profile, allMeals, context.foodDislikes, context.budgetKcal);
  if (!found) return [];
  return rankSwapOptions(found.pool, found.current, context);
}

/** Best replacement in the same slot and diet, within ±75 kcal, or null. */
export function findSwap(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[] = MEALS,
  { recentMealIds, offeredMealIds, favoriteMealIds, foodDislikes, foodLikes, taste, budgetKcal }: SwapContext = {},
): Meal | null {
  const found = swapCandidates(day, slot, profile, allMeals, foodDislikes, budgetKcal);
  if (!found) return null;
  const fresh = found.pool.filter((m) => !offeredMealIds?.has(m.id));
  // Everything has been shown: start the cycle over.
  const options = fresh.length ? fresh : found.pool;
  return rankSwapOptions(options, found.current, { recentMealIds, favoriteMealIds, foodLikes, taste })[0] ?? null;
}

export function recentMealIds(plan: DailyPlan[], dayNumber: number): Set<string> {
  return new Set(
    plan
      .filter((d) => d.dayNumber < dayNumber && d.dayNumber >= dayNumber - 2)
      .flatMap((d) => d.meals.map((m) => m.mealId)),
  );
}

/** Which of a day's slots a library meal should replace. */
export function targetSlot(day: DailyPlan, meal: Meal): MealSlot {
  const slots = day.meals.map((m) => m.slot);
  const own = [meal.slot, ...(meal.alsoFits ?? [])].find((s) => slots.includes(s));
  // Only breakfast can be missing (2 meals + snack); lunch is the closest slot.
  return own ?? slots[0];
}

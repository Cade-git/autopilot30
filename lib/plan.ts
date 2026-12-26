import { clamp } from "./calc";
import { PLAN_DAYS } from "./config";
import { MEALS } from "./data/meals";
import { addDays, daysBetween } from "./dates";
import { customRecipesToMeals, isCustomRecipeId, type CustomRecipe } from "./logic/customRecipes";
import { filterMealsForSlot, mealAllowedByPrefs, mealLikeScore } from "./logic/foodPrefs";
import type {
  DailyPlan,
  DietPreference,
  FastFoodOrder,
  Meal,
  MealSlot,
  PlannedMeal,
  UserProfile,
} from "./types";

const MEALS_BY_ID = new Map(MEALS.map((m) => [m.id, m]));
const CUSTOM_MEALS = new Map<string, Meal>();

/** Keep custom recipes resolvable by getMeal on the client and during plan rebuilds. */
export function setCustomMeals(recipes: readonly CustomRecipe[] | undefined): void {
  CUSTOM_MEALS.clear();
  for (const meal of customRecipesToMeals(recipes)) CUSTOM_MEALS.set(meal.id, meal);
}

export function mealsForPlan(customRecipes: readonly CustomRecipe[] | undefined = []): Meal[] {
  return [...MEALS, ...customRecipesToMeals(customRecipes)];
}

const REMOVED_RECIPE: Omit<Meal, "id"> = {
  name: "Deleted recipe", slot: "dinner", prepMinutes: 1, calories: 400, proteinG: 30, carbs: 35, fat: 12, fiber: 5,
  tags: [], ingredients: [], steps: ["This recipe was deleted. Swap this meal for another one."], emoji: "📝",
};

export function getMeal(id: string): Meal {
  const meal = MEALS_BY_ID.get(id) ?? CUSTOM_MEALS.get(id);
  if (meal) return meal;
  // A recipe that was deleted, or has not reached this device yet, must not take the whole screen down.
  if (isCustomRecipeId(id)) return { ...REMOVED_RECIPE, id };
  throw new Error(`Unknown meal id: ${id}`);
}

export function mealExists(id: string): boolean {
  return MEALS_BY_ID.has(id) || CUSTOM_MEALS.has(id);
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

export function passesDietFilter(meal: Meal, diet: DietPreference): boolean {
  if (isCustomRecipeId(meal.id)) return true;
  switch (diet) {
    case "standard":
      return true;
    case "no_pork":
      return !meal.tags.includes("contains_pork");
    case "vegetarian":
      return meal.tags.includes("vegetarian");
    case "microwave_only":
      return meal.tags.includes("microwave_only");
  }
}

/** Microwave-only users see everything: fast food is already prepared. */
export function fastFoodAllowed(order: FastFoodOrder, diet: DietPreference): boolean {
  if (diet === "vegetarian") return order.vegetarian;
  if (diet === "no_pork") return !order.containsPork;
  return true;
}

export const fitsSlot = (m: Meal, slot: MealSlot) => m.slot === slot || !!m.alsoFits?.includes(slot);

export interface PlanPrefs {
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
}

export function generatePlan(
  profile: Pick<UserProfile, "dietPreference" | "mealsPerDay" | "startDate">,
  allMeals: Meal[] = MEALS,
  favoriteMealIds: readonly string[] = [],
  prefs: PlanPrefs = {},
): DailyPlan[] {
  const dislikes = prefs.foodDislikes ?? [];
  const likes = prefs.foodLikes ?? [];
  const favorites = new Set(prefs.favoriteMealIds ?? favoriteMealIds);
  const allowed = allMeals
    .filter((m) => passesDietFilter(m, profile.dietPreference))
    .sort((a, b) => a.id.localeCompare(b.id));
  const slots = slotsFor(profile.mealsPerDay);
  const candidates = slots.map((slot) => filterMealsForSlot(allowed, (m) => fitsSlot(m, slot), dislikes));

  const days: DailyPlan[] = [];
  for (let d = 1; d <= PLAN_DAYS; d++) {
    const used = new Set<string>();
    const meals = slots.map((slot, s): PlannedMeal => {
      const pool = candidates[s];
      const base = d - 1 + s * 2;
      const at = (offset: number) => pool[(base + offset) % pool.length];
      // Rotation from the blueprint. Meals that fit two slots can land twice on one
      // day, so then look further along (next-door last: it is tomorrow's pick).
      const offsets = [0, ...pool.map((_, i) => i).slice(2), 1];
      const yesterday = days[d - 2]?.meals[s].mealId;
      const rotated =
        offsets.map(at).find((m) => !used.has(m.id) && (pool.length < 2 || m.id !== yesterday)) ??
        offsets.map(at).find((m) => !used.has(m.id)) ??
        at(0);
      const pick = pickPreferred(pool, favorites, likes, used, yesterday, rotated, d, s) ?? rotated;
      used.add(pick.id);
      return { slot, mealId: pick.id, originalMealId: pick.id, swapCount: 0, eaten: false };
    });
    days.push({ dayNumber: d, date: addDays(profile.startDate, d - 1), meals });
  }
  return days;
}

/**
 * Slot a compatible favorite or liked meal in more often than the plain rotation, but skip it when
 * it was used yesterday in this slot or already appears today, so the month stays varied.
 */
function pickPreferred(
  pool: Meal[],
  favorites: ReadonlySet<string>,
  likes: readonly string[],
  used: ReadonlySet<string>,
  yesterday: string | undefined,
  rotated: Meal,
  dayNumber: number,
  slotIndex: number,
): Meal | null {
  const preferred = (m: Meal) => favorites.has(m.id) || mealLikeScore(m, likes) > 0;
  if (![...pool].some(preferred)) return null;
  const eligible = pool.filter(
    (m) => preferred(m) && !used.has(m.id) && (pool.length < 2 || m.id !== yesterday),
  );
  if (!eligible.length) return null;
  if (preferred(rotated)) return rotated;
  // Every other day per slot, cycling through the eligible preferred meals.
  if ((dayNumber + slotIndex) % 2 === 0) return null;
  const ranked = [...eligible].sort(
    (a, b) =>
      Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
      mealLikeScore(b, likes) - mealLikeScore(a, likes) ||
      a.id.localeCompare(b.id),
  );
  return ranked[(dayNumber + slotIndex) % ranked.length];
}

export function currentDayNumber(startDate: string, today: string): number {
  return clamp(daysBetween(startDate, today) + 1, 1, PLAN_DAYS);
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
}

/** Best replacement in the same slot and diet, within ±75 kcal, or null. */
export function findSwap(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[] = MEALS,
  { recentMealIds, offeredMealIds, favoriteMealIds, foodDislikes, foodLikes }: SwapContext = {},
): Meal | null {
  const planned = day.meals.find((m) => m.slot === slot);
  if (!planned) return null;
  const current = getMeal(planned.mealId);

  const compatible = allMeals.filter(
    (m) =>
      fitsSlot(m, slot) &&
      passesDietFilter(m, profile.dietPreference) &&
      m.id !== current.id &&
      !day.meals.some((pm) => pm.mealId === m.id) &&
      Math.abs(m.calories - current.calories) <= 75,
  );
  const allowed = compatible.filter((m) => mealAllowedByPrefs(m, foodDislikes));
  const pool = allowed.length ? allowed : compatible;
  const fresh = pool.filter((m) => !offeredMealIds?.has(m.id));
  // Everything has been shown: start the cycle over.
  const options = fresh.length ? fresh : pool;

  const favorites = new Set(favoriteMealIds);
  return (
    [...options].sort(
      (a, b) =>
        Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
        mealLikeScore(b, foodLikes) - mealLikeScore(a, foodLikes) ||
        Number(recentMealIds?.has(a.id) ?? false) - Number(recentMealIds?.has(b.id) ?? false) ||
        b.proteinG - a.proteinG ||
        Math.abs(a.calories - current.calories) - Math.abs(b.calories - current.calories) ||
        a.id.localeCompare(b.id),
    )[0] ?? null
  );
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

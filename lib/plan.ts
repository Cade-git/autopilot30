import { clamp } from "./calc";
import { PLAN_DAYS } from "./config";
import { mealFitsWeekCores, pickWeekCoreProteins, weekIndexForDay, type CoreProteinFamily } from "./coreProteins";
import { MEALS } from "./data/meals";
import { STAPLES } from "./data/staples";
import { addDays, daysBetween } from "./dates";
import { customRecipesToMeals, isCustomRecipeId, type CustomRecipe } from "./logic/customRecipes";
import { filterMealsForSlot, mealIsPlannable, mealLikeScore } from "./logic/foodPrefs";

/** Favorited meals occupy this many tickets in each slot's deterministic candidate pool. */
export const FAVORITE_MEAL_WEIGHT = 4;
/** Custom recipes are leaned into next to favorites, slightly below a hearted library meal. */
export const CUSTOM_RECIPE_WEIGHT = 3;
/** Each matched like adds this many ranking points / tickets, layered on favorite-meal weighting. */
export const LIKE_MATCH_BOOST = 3;
/** @deprecated Use LIKE_MATCH_BOOST. Kept so older imports still resolve. */
export const LIKED_MEAL_WEIGHT = LIKE_MATCH_BOOST;
import type {
  DailyPlan,
  DietPreference,
  FastFoodOrder,
  Meal,
  MealSlot,
  PlannedMeal,
  UserProfile,
} from "./types";

const MEALS_BY_ID = new Map([...MEALS, ...STAPLES].map((m) => [m.id, m]));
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

/** Stands in for a recipe that was deleted, or that has not reached this device yet, so the plan still opens. */
const MISSING_RECIPE = (id: string): Meal => ({
  id, name: "Saved recipe", slot: "dinner", prepMinutes: 20, calories: 450, proteinG: 30, carbs: 45, fat: 15, fiber: 5, tags: [], ingredients: [], steps: [], emoji: "📝",
});

export function getMeal(id: string): Meal {
  const meal = MEALS_BY_ID.get(id) ?? CUSTOM_MEALS.get(id) ?? (isCustomRecipeId(id) ? MISSING_RECIPE(id) : undefined);
  if (!meal) throw new Error(`Unknown meal id: ${id}`);
  return meal;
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

/** 30 days of meals, or none when the dislikes leave nothing to plan with. A disliked food is never used. */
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
    .sort((a, b) => a.id.localeCompare(b.id) || a.name.localeCompare(b.name));
  const slots = slotsFor(profile.mealsPerDay);
  const candidates = slots.map((slot) => filterMealsForSlot(allowed, (m) => fitsSlot(m, slot), dislikes, slot, STAPLES));
  // Everything is disliked. The caller asks for more likes instead (NEEDS_LIKES in Toast).
  if (candidates.some((pool) => !pool.length)) return [];

  const weekCores = Array.from({ length: Math.ceil(PLAN_DAYS / 7) }, (_, week) =>
    pickWeekCoreProteins(allowed, profile.dietPreference, week, likes, dislikes, slots),
  );

  const days: DailyPlan[] = [];
  for (let d = 1; d <= PLAN_DAYS; d++) {
    const used = new Set<string>();
    const cores = weekCores[weekIndexForDay(d)] ?? [];
    const meals = slots.map((slot, s): PlannedMeal => {
      const pool = clusteredPool(candidates[s], cores, favorites);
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
      const boosted = favorites.size > 0 || pool.some((m) => isCustomRecipeId(m.id));
      const pick = boosted
        ? pickWeighted(pool, favorites, likes, used, yesterday, d, s) ?? rotated
        : pickPreferred(pool, favorites, likes, used, yesterday, rotated, d, s) ?? rotated;
      used.add(pick.id);
      return { slot, mealId: pick.id, originalMealId: pick.id, swapCount: 0, eaten: false };
    });
    days.push({ dayNumber: d, date: addDays(profile.startDate, d - 1), meals });
  }
  return days;
}

/** Keep a slot usable: prefer this week's 3–4 proteins, but never empty the pool. */
function clusteredPool(pool: Meal[], cores: readonly CoreProteinFamily[], favorites: ReadonlySet<string>): Meal[] {
  if (!cores.length || pool.length < 2) return pool;
  const clustered = pool.filter((meal) => mealFitsWeekCores(meal, cores) || favorites.has(meal.id) || isCustomRecipeId(meal.id));
  return clustered.length >= 2 ? clustered : pool;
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

export function mealPlanWeight(
  meal: Meal,
  favorites: ReadonlySet<string>,
  likes: readonly string[] = [],
): number {
  const likeBoost = LIKE_MATCH_BOOST * mealLikeScore(meal, likes);
  if (favorites.has(meal.id)) return FAVORITE_MEAL_WEIGHT + likeBoost;
  if (isCustomRecipeId(meal.id)) return CUSTOM_RECIPE_WEIGHT + likeBoost;
  return 1 + likeBoost;
}

/** Spread weighted tickets evenly so favorites land across the month, not in one clump. */
export function expandWeightedPool(
  pool: Meal[],
  favorites: ReadonlySet<string>,
  likes: readonly string[] = [],
): Meal[] {
  if (!pool.length) return pool;
  const items = pool.map((meal) => ({ meal, weight: mealPlanWeight(meal, favorites, likes), placed: 0 }));
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const expanded: Meal[] = [];
  for (let i = 0; i < total; i++) {
    let best = items[0];
    let bestScore = -Infinity;
    for (const item of items) {
      const score = (item.weight * (i + 1)) / total - item.placed;
      if (score > bestScore + 1e-12) {
        bestScore = score;
        best = item;
      }
    }
    expanded.push(best.meal);
    best.placed += 1;
  }
  return expanded;
}

function pickWeighted(
  pool: Meal[],
  favorites: ReadonlySet<string>,
  likes: readonly string[],
  used: ReadonlySet<string>,
  yesterday: string | undefined,
  dayNumber: number,
  slotIndex: number,
): Meal | null {
  if (!pool.length) return null;
  const expanded = expandWeightedPool(pool, favorites, likes);
  const stride = 5 + slotIndex * 2;
  const start = ((dayNumber - 1) * stride + slotIndex * 3) % expanded.length;
  const at = (offset: number) => expanded[(start + offset) % expanded.length];
  const eligible = (meal: Meal, allowYesterday: boolean) =>
    !used.has(meal.id) && (allowYesterday || pool.length < 2 || meal.id !== yesterday);
  for (let offset = 0; offset < expanded.length; offset++) {
    const meal = at(offset);
    if (eligible(meal, false)) return meal;
  }
  for (let offset = 0; offset < expanded.length; offset++) {
    const meal = at(offset);
    if (eligible(meal, true)) return meal;
  }
  return pool.find((meal) => !used.has(meal.id)) ?? pool[0];
}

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
}

function swapCandidates(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[],
  foodDislikes?: readonly string[],
): { current: Meal; pool: Meal[] } | null {
  const planned = day.meals.find((m) => m.slot === slot);
  if (!planned) return null;
  const current = getMeal(planned.mealId);
  const dietSlot = allMeals.filter(
    (m) =>
      fitsSlot(m, slot) &&
      passesDietFilter(m, profile.dietPreference) &&
      m.id !== current.id &&
      !day.meals.some((pm) => pm.mealId === m.id),
  );
  const within75 = (meals: Meal[]) => meals.filter((m) => Math.abs(m.calories - current.calories) <= 75);
  const dislikeFree = (meals: Meal[]) => meals.filter((m) => mealIsPlannable(m, foodDislikes));
  const preferred = dislikeFree(within75(dietSlot));
  if (preferred.length) return { current, pool: preferred };
  // Dislikes stay excluded even when the ±75 kcal window is empty, as long as any diet match remains.
  if (foodDislikes?.length) {
    const anyAllowed = dislikeFree(dietSlot);
    if (anyAllowed.length) {
      const closest = Math.min(...anyAllowed.map((m) => Math.abs(m.calories - current.calories)));
      return { current, pool: anyAllowed.filter((m) => Math.abs(m.calories - current.calories) === closest) };
    }
  }
  // Nothing is left that they like. No swap is better than a food they asked us to leave out.
  return { current, pool: [] };
}

function rankSwapOptions(
  options: Meal[],
  current: Meal,
  { recentMealIds, favoriteMealIds, foodLikes }: SwapContext,
): Meal[] {
  const favorites = new Set(favoriteMealIds);
  return [...options].sort(
    (a, b) =>
      Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
      LIKE_MATCH_BOOST * mealLikeScore(b, foodLikes) - LIKE_MATCH_BOOST * mealLikeScore(a, foodLikes) ||
      Number(recentMealIds?.has(a.id) ?? false) - Number(recentMealIds?.has(b.id) ?? false) ||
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
  const found = swapCandidates(day, slot, profile, allMeals, context.foodDislikes);
  if (!found) return [];
  return rankSwapOptions(found.pool, found.current, context);
}

/** Best replacement in the same slot and diet, within ±75 kcal, or null. */
export function findSwap(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[] = MEALS,
  { recentMealIds, offeredMealIds, favoriteMealIds, foodDislikes, foodLikes }: SwapContext = {},
): Meal | null {
  const found = swapCandidates(day, slot, profile, allMeals, foodDislikes);
  if (!found) return null;
  const fresh = found.pool.filter((m) => !offeredMealIds?.has(m.id));
  // Everything has been shown: start the cycle over.
  const options = fresh.length ? fresh : found.pool;
  return rankSwapOptions(options, found.current, { recentMealIds, favoriteMealIds, foodLikes })[0] ?? null;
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

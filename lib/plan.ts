import { clamp } from "./calc";
import { PLAN_DAYS } from "./config";
import { mealFitsWeekCores, pickWeekCoreProteins, weekIndexForDay, type CoreProteinFamily } from "./coreProteins";
import { MEALS } from "./data/meals";
import { addDays, daysBetween } from "./dates";
import { customRecipesToMeals, isCustomRecipeId, type CustomRecipe } from "./logic/customRecipes";
import { filterMealsForSlot, mealAllowedByPrefs, mealLikeScore } from "./logic/foodPrefs";
import { safeMeals } from "./logic/allergens";
import { NO_FIT, type PlanFit } from "./logic/personal";
import { changesWeights, fitWeight, narrowToFit } from "./mealFit";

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

export function getMeal(id: string): Meal {
  const meal = MEALS_BY_ID.get(id) ?? CUSTOM_MEALS.get(id);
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

export function slotsFor(mealsPerDay: 2 | 3, snack = true): MealSlot[] {
  const main: MealSlot[] = mealsPerDay === 3 ? ["breakfast", "lunch", "dinner"] : ["lunch", "dinner"];
  return snack ? [...main, "snack"] : main;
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
  /** Allergies, cooking time, budget, snack and learned tastes. */
  fit?: PlanFit;
}

/** A slot is left out when no meal in it is safe for the person's allergies: an allergen is never the fallback. */
export function generatePlan(
  profile: Pick<UserProfile, "dietPreference" | "mealsPerDay" | "startDate">,
  allMeals: Meal[] = MEALS,
  favoriteMealIds: readonly string[] = [],
  prefs: PlanPrefs = {},
): DailyPlan[] {
  const dislikes = prefs.foodDislikes ?? [];
  const likes = prefs.foodLikes ?? [];
  const favorites = new Set(prefs.favoriteMealIds ?? favoriteMealIds);
  const fit = prefs.fit ?? NO_FIT;
  const allowed = safeMeals(allMeals, fit)
    .filter((m) => passesDietFilter(m, profile.dietPreference))
    .sort((a, b) => a.id.localeCompare(b.id));
  const bySlot = slotsFor(profile.mealsPerDay, fit.snack)
    .map((slot) => ({ slot, pool: narrowToFit(filterMealsForSlot(allowed, (m) => fitsSlot(m, slot), dislikes), fit) }))
    .filter(({ pool }) => pool.length > 0);
  const slots = bySlot.map(({ slot }) => slot);
  const candidates = bySlot.map(({ pool }) => pool);
  const personalWeights = changesWeights(fit);
  // Each 30 days starts somewhere else, so a meal that comes up rarely still gets its turn in some month.
  const seed = Math.max(0, daysBetween("2020-01-01", profile.startDate));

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
      const pick = personalWeights
        ? pickWeighted(pool, favorites, likes, used, yesterday, d, s, fit, seed) ?? rotated
        : boosted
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
  fit?: PlanFit,
): Meal[] {
  if (!pool.length) return pool;
  // Personal weights are fractions, so everybody gets four tickets to scale. At least one is always left.
  const tickets = (meal: Meal) => {
    const base = mealPlanWeight(meal, favorites, likes);
    return fit ? Math.max(1, Math.round(4 * base * fitWeight(meal, fit))) : base;
  };
  const items = pool.map((meal) => ({ meal, weight: tickets(meal), placed: 0 }));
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

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function pickWeighted(
  pool: Meal[],
  favorites: ReadonlySet<string>,
  likes: readonly string[],
  used: ReadonlySet<string>,
  yesterday: string | undefined,
  dayNumber: number,
  slotIndex: number,
  fit?: PlanFit,
  seed = 0,
): Meal | null {
  if (!pool.length) return null;
  const expanded = expandWeightedPool(pool, favorites, likes, fit);
  let stride = 5 + slotIndex * 2;
  // Step through every ticket before repeating one.
  if (fit) while (gcd(stride, expanded.length) > 1) stride++;
  const start = ((dayNumber - 1) * stride + slotIndex * 3 + seed) % expanded.length;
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
  /** Allergies are never offered; tastes, cooking time and budget order what is left. */
  fit?: PlanFit;
}

function swapCandidates(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[],
  foodDislikes?: readonly string[],
  fit: PlanFit = NO_FIT,
): { current: Meal; pool: Meal[] } | null {
  const planned = day.meals.find((m) => m.slot === slot);
  if (!planned) return null;
  const current = getMeal(planned.mealId);
  const dietSlot = safeMeals(allMeals, fit).filter(
    (m) =>
      fitsSlot(m, slot) &&
      passesDietFilter(m, profile.dietPreference) &&
      m.id !== current.id &&
      !day.meals.some((pm) => pm.mealId === m.id),
  );
  const within75 = (meals: Meal[]) => meals.filter((m) => Math.abs(m.calories - current.calories) <= 75);
  const dislikeFree = (meals: Meal[]) => meals.filter((m) => mealAllowedByPrefs(m, foodDislikes));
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
  // Last resort: stay inside ±75 kcal. Disliked meals appear only when nothing else fits.
  return { current, pool: within75(dietSlot) };
}

function rankSwapOptions(
  options: Meal[],
  current: Meal,
  { recentMealIds, favoriteMealIds, foodLikes, fit = NO_FIT }: SwapContext,
): Meal[] {
  const favorites = new Set(favoriteMealIds);
  const tooSlow = (m: Meal) => Number(m.prepMinutes > fit.cookTime);
  return [...options].sort(
    (a, b) =>
      Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
      LIKE_MATCH_BOOST * mealLikeScore(b, foodLikes) - LIKE_MATCH_BOOST * mealLikeScore(a, foodLikes) ||
      Number(recentMealIds?.has(a.id) ?? false) - Number(recentMealIds?.has(b.id) ?? false) ||
      tooSlow(a) - tooSlow(b) ||
      fitWeight(b, fit) - fitWeight(a, fit) ||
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
  const found = swapCandidates(day, slot, profile, allMeals, context.foodDislikes, context.fit);
  if (!found) return [];
  return rankSwapOptions(found.pool, found.current, context);
}

/** Best replacement in the same slot and diet, within ±75 kcal, or null. */
export function findSwap(
  day: DailyPlan,
  slot: MealSlot,
  profile: Pick<UserProfile, "dietPreference">,
  allMeals: Meal[] = MEALS,
  { recentMealIds, offeredMealIds, favoriteMealIds, foodDislikes, foodLikes, fit }: SwapContext = {},
): Meal | null {
  const found = swapCandidates(day, slot, profile, allMeals, foodDislikes, fit);
  if (!found) return null;
  const fresh = found.pool.filter((m) => !offeredMealIds?.has(m.id));
  // Everything has been shown: start the cycle over.
  const options = fresh.length ? fresh : found.pool;
  return rankSwapOptions(options, found.current, { recentMealIds, favoriteMealIds, foodLikes, fit })[0] ?? null;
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
  // Breakfast or the snack can be missing; the first meal of the day stands in.
  return own ?? slots[0];
}

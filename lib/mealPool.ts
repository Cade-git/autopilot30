import { goalOf, type Goal } from "./calc";
import { MEALS } from "./data/library";
import { isMainSlot, isMeatless, PROTEIN_MIX, suitsStyle } from "./eatingStyle";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealIsPlannable } from "./logic/foodPrefs";
import type { DietPreference, Meal, MealProtein, MealSlot, UserProfile } from "./types";

/** Which library meals may be put on somebody's plan. Shared by the planner, the protein step and swaps. */

export const QUICK_MINUTES = 20;
/** Little work, but hours on the stove or in the slow cooker, isn't quick. */
const LONG = /\b(?:hours?|slow cooker|overnight)\b/i;
const takesLong = (meal: Pick<Meal, "steps" | "slot">) => meal.slot !== "breakfast" && meal.slot !== "snack" && meal.steps.some((step) => LONG.test(step));
export const isQuick = (meal: Pick<Meal, "tags" | "prepMinutes" | "steps" | "slot">) =>
  meal.tags.includes("microwave_only") || (!takesLong(meal) && (meal.tags.includes("quick") || meal.prepMinutes <= QUICK_MINUTES));
export const isTreat = (meal: Pick<Meal, "tags">) => meal.tags.includes("treat");

/** Comfort food a week may hold. It is counted like any other meal, so the calories stay the same. */
export const TREATS_PER_WEEK: Record<Goal, number> = { lose: 1, maintain: 3, gain: 2 };

export const treatsPerWeek = (profile: Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg">>) =>
  TREATS_PER_WEEK[profile.startWeightKg && profile.goalWeightKg ? goalOf({ startWeightKg: profile.startWeightKg, goalWeightKg: profile.goalWeightKg }) : "lose"];

const TEXT: [MealProtein, RegExp][] = [
  ["seafood", /\b(shrimp|prawn|salmon|tuna|cod|tilapia|fish|scallops?|crab)\b/i],
  ["beef", /\b(beef|steak|sirloin|brisket)\b(?! broth)/i],
  ["chicken", /\b(chicken|turkey)\b(?! broth)/i],
  ["pork", /\b(pork|bacon|ham|sausage)\b/i],
];
/** What a meal is built around. A person's own recipes don't say, so their ingredients do. */
export function proteinOf(meal: Meal): MealProtein {
  if (meal.protein) return meal.protein;
  const text = [meal.name, ...meal.ingredients.map((i) => i.name)].join(" ");
  return TEXT.find(([, pattern]) => pattern.test(text))?.[0] ?? "vegetarian";
}

export const fitsSlot = (m: Meal, slot: MealSlot) => m.slot === slot || !!m.alsoFits?.includes(slot);

/** Built around tofu or soy. A meat eater's plan has one only when nothing else is left. */
const SOY = /\b(tofu|tempeh|edamame|soy)\b/i;
const isSoy = (meal: Pick<Meal, "name">) => SOY.test(meal.name) && !/edamame-style/i.test(meal.name);

/** Fewer than this and "Quick meals only" would repeat the same few dishes, so slightly longer ones join in. */
const ENOUGH_QUICK = 5;

function quickest(meals: Meal[]): Meal[] {
  for (const minutes of [QUICK_MINUTES, 25, 30, 40]) {
    const fast = meals.filter((meal) => isQuick(meal) || (!takesLong(meal) && meal.prepMinutes <= minutes));
    if (fast.length >= Math.min(ENOUGH_QUICK, meals.length)) return fast;
  }
  return meals;
}

export type PoolProfile = Pick<UserProfile, "dietPreference"> & Partial<Pick<UserProfile, "quickMeals">>;

/**
 * The library meals for one slot: their style, never a disliked food. Somebody who eats meat gets a meatless lunch or
 * dinner only when their dislikes leave no other. Empty when nothing is left at all.
 */
export function mealsForSlot(slot: MealSlot, profile: PoolProfile, dislikes: readonly string[] | undefined, allMeals: readonly Meal[] = MEALS): Meal[] {
  const style: DietPreference = profile.dietPreference;
  const liked = allMeals.filter((meal) => fitsSlot(meal, slot) && mealIsPlannable(meal, dislikes) && (isCustomRecipeId(meal.id) || suitsStyle(meal, style)));
  const styled = liked.filter((meal) => isCustomRecipeId(meal.id) || suitsStyle(meal, style, slot));
  const usual = style === "vegetarian" ? styled : styled.filter((meal) => isCustomRecipeId(meal.id) || !isSoy(meal));
  const pool = usual.length ? usual : styled.length ? styled : liked;
  if (!profile.quickMeals) return pool;
  if (!isMainSlot(slot)) return quickest(pool);
  // Per protein, so choosing quick meals doesn't turn a beef lover's week into chicken.
  const kinds = [...new Set(pool.map(proteinOf))];
  return kinds.flatMap((kind) => quickest(pool.filter((meal) => proteinOf(meal) === kind)));
}

/** Shares of beef, chicken and seafood for the proteins somebody can still eat. */
export function proteinShares(style: DietPreference, pool: readonly Meal[]): Map<MealProtein, number> {
  const there = new Set(pool.map(proteinOf));
  const wanted = Object.entries(PROTEIN_MIX[style]).filter(([kind]) => there.has(kind as MealProtein)) as [MealProtein, number][];
  const shares = wanted.length ? wanted : [...there].map((kind) => [kind, 1] as [MealProtein, number]);
  const total = shares.reduce((sum, [, share]) => sum + share, 0);
  return new Map(shares.map(([kind, share]) => [kind, share / total]));
}

export { isMeatless };

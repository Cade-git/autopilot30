import { isCustomRecipeId } from "./customRecipes";
import type { Meal } from "../types";

/** Chip ids stored in `foodDislikes`. Custom exclusions are stored as the typed text. */
export const DISLIKE_CHIPS = [
  { id: "fish_seafood", label: "Fish & Seafood" },
  { id: "eggs", label: "Eggs" },
  { id: "dairy", label: "Dairy" },
  { id: "pork", label: "Pork" },
  { id: "beef", label: "Beef" },
  { id: "chicken", label: "Chicken" },
  { id: "tofu_soy", label: "Tofu & Soy" },
  { id: "mushrooms", label: "Mushrooms" },
  { id: "nuts", label: "Nuts" },
  { id: "spicy", label: "Spicy" },
  { id: "gluten", label: "Gluten" },
  { id: "avocado", label: "Avocado" },
] as const;

export const LIKE_CHIPS = [
  { id: "chicken", label: "Chicken" },
  { id: "beef", label: "Beef" },
  { id: "seafood", label: "Seafood" },
  { id: "eggs", label: "Eggs" },
  { id: "greek_yogurt", label: "Greek Yogurt" },
  { id: "bowls_tacos", label: "Bowls & Tacos" },
  { id: "no_cook", label: "No-Cook / Fast" },
  { id: "sweet_breakfasts", label: "Sweet Breakfasts" },
] as const;

export type DislikeChipId = (typeof DISLIKE_CHIPS)[number]["id"];
export type LikeChipId = (typeof LIKE_CHIPS)[number]["id"];

const DISLIKE_IDS = new Set<string>(DISLIKE_CHIPS.map((c) => c.id));
const LIKE_IDS = new Set<string>(LIKE_CHIPS.map((c) => c.id));

const DISLIKE_SYNONYMS: Record<DislikeChipId, readonly string[]> = {
  fish_seafood: ["salmon", "tuna", "shrimp", "cod", "tilapia", "fish", "seafood", "crab", "scallop"],
  eggs: ["egg whites", "egg white", "eggs", "egg"],
  dairy: ["yogurt", "cottage cheese", "cheese", "milk", "whey", "butter", "parmesan", "feta", "mozzarella", "dairy", "protein shake", "casein"],
  pork: ["pork", "bacon", "ham", "sausage"],
  beef: ["beef", "steak"],
  chicken: ["chicken"],
  tofu_soy: ["tofu", "soy", "edamame", "tempeh"],
  mushrooms: ["mushroom", "mushrooms"],
  nuts: ["almond", "peanut", "walnut", "cashew", "pecan", "pistachio", "nuts", "nut butter"],
  spicy: ["spicy", "buffalo", "jalapeno", "jalapeño", "chili", "chilli", "hot sauce", "sriracha", "curry"],
  gluten: ["bread", "tortilla", "pasta", "wrap", "bagel", "pita", "oats", "granola", "bun", "english muffin", "cracker", "wheat"],
  avocado: ["avocado"],
};

const LIKE_SYNONYMS: Record<LikeChipId, readonly string[]> = {
  chicken: ["chicken"],
  beef: ["beef", "steak"],
  seafood: ["salmon", "tuna", "shrimp", "cod", "tilapia", "fish", "seafood"],
  eggs: ["egg whites", "egg white", "eggs", "egg"],
  greek_yogurt: ["greek yogurt", "yogurt"],
  bowls_tacos: ["bowl", "taco", "burrito"],
  no_cook: ["no_cook"],
  sweet_breakfasts: ["berry", "berries", "banana", "honey", "granola", "cinnamon", "chocolate", "parfait"],
};

const MAX_PREFS = 40;
const MAX_PREF_LEN = 40;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word match so "egg" hits eggs and "ham" does not hit hamburger. */
function hasKeyword(haystack: string, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return false;
  if (needle.includes(" ")) return haystack.includes(needle);
  return new RegExp(`(?:^|[^a-z])${escapeRegExp(needle)}(?:$|[^a-z])`).test(haystack);
}

export function mealSearchText(meal: Meal): string {
  return [meal.name, meal.slot, ...(meal.alsoFits ?? []), ...meal.tags, ...meal.ingredients.map((i) => i.name), ...meal.steps]
    .join(" ")
    .toLowerCase();
}

function porkSausageOnly(text: string): boolean {
  if (hasKeyword(text, "pork") || hasKeyword(text, "bacon") || hasKeyword(text, "ham")) return true;
  if (!hasKeyword(text, "sausage")) return false;
  // Chicken and turkey sausage meals often say just "sausage" in the steps.
  if (text.includes("chicken sausage") || text.includes("turkey sausage")) return false;
  return true;
}

function matchesDislikeChip(meal: Meal, chip: DislikeChipId, text: string): boolean {
  if (chip === "pork") {
    return hasKeyword(text, "pork") || hasKeyword(text, "bacon") || hasKeyword(text, "ham") || porkSausageOnly(text) || meal.tags.includes("contains_pork");
  }
  if (chip === "gluten") {
    return DISLIKE_SYNONYMS.gluten.some((word) => hasKeyword(text, word));
  }
  if (chip === "dairy") {
    const dairyIngredient = meal.ingredients.some((ingredient) => ingredient.aisle === "dairy_eggs" && !/\begg/.test(ingredient.name.toLowerCase()));
    return dairyIngredient || DISLIKE_SYNONYMS.dairy.some((word) => hasKeyword(text, word));
  }
  if (chip === "eggs") {
    const eggIngredient = meal.ingredients.some((ingredient) => /\begg/.test(ingredient.name.toLowerCase()));
    return eggIngredient || DISLIKE_SYNONYMS.eggs.some((word) => hasKeyword(text, word));
  }
  return DISLIKE_SYNONYMS[chip].some((word) => hasKeyword(text, word));
}

function matchesLikeChip(meal: Meal, chip: LikeChipId, text: string): boolean {
  if (chip === "no_cook") return meal.tags.includes("no_cook") || meal.prepMinutes <= 5;
  if (chip === "sweet_breakfasts") {
    const breakfast = meal.slot === "breakfast" || !!meal.alsoFits?.includes("breakfast");
    return breakfast && LIKE_SYNONYMS.sweet_breakfasts.some((word) => hasKeyword(text, word));
  }
  if (chip === "bowls_tacos") return LIKE_SYNONYMS.bowls_tacos.some((word) => hasKeyword(text, word));
  return LIKE_SYNONYMS[chip].some((word) => hasKeyword(text, word));
}

export function normalizeFoodPrefList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const value = raw.trim().toLowerCase().slice(0, MAX_PREF_LEN);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
    if (out.length >= MAX_PREFS) break;
  }
  return out;
}

export function isFoodPrefList(ids: unknown): boolean {
  if (!Array.isArray(ids) || ids.length > MAX_PREFS) return false;
  return ids.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= MAX_PREF_LEN);
}

export function mealMatchesDislike(meal: Meal, dislike: string): boolean {
  const key = dislike.trim().toLowerCase();
  if (!key) return false;
  const text = mealSearchText(meal);
  if (DISLIKE_IDS.has(key)) return matchesDislikeChip(meal, key as DislikeChipId, text);
  return hasKeyword(text, key) || text.includes(key);
}

export function mealIsDisliked(meal: Meal, foodDislikes: readonly string[] | undefined): boolean {
  return (foodDislikes ?? []).some((dislike) => mealMatchesDislike(meal, dislike));
}

export function mealMatchesLike(meal: Meal, like: string): boolean {
  const key = like.trim().toLowerCase();
  if (!key) return false;
  const text = mealSearchText(meal);
  if (LIKE_IDS.has(key)) return matchesLikeChip(meal, key as LikeChipId, text);
  return hasKeyword(text, key) || text.includes(key);
}

export function mealLikeScore(meal: Meal, foodLikes: readonly string[] | undefined): number {
  return (foodLikes ?? []).reduce((score, like) => score + (mealMatchesLike(meal, like) ? 1 : 0), 0);
}

export function mealAllowedByPrefs(meal: Meal, foodDislikes: readonly string[] | undefined): boolean {
  if (isCustomRecipeId(meal.id)) return true;
  return !mealIsDisliked(meal, foodDislikes);
}

/** Keep meals that pass the diet and dislike filters. If a slot would be empty, fall back to the diet-only pool. */
export function filterMealsForSlot(
  meals: Meal[],
  slotFits: (meal: Meal) => boolean,
  foodDislikes: readonly string[] | undefined,
): Meal[] {
  const fitting = meals.filter(slotFits);
  const allowed = fitting.filter((meal) => mealAllowedByPrefs(meal, foodDislikes));
  return allowed.length ? allowed : fitting.length ? fitting : meals;
}

export function dislikeLabel(id: string): string {
  return DISLIKE_CHIPS.find((c) => c.id === id)?.label ?? id;
}

export function likeLabel(id: string): string {
  return LIKE_CHIPS.find((c) => c.id === id)?.label ?? id;
}

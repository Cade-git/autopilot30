import { fromLibrary } from "../data/library";
import { MEALS } from "../data/meals";
import { avoids } from "./avoidFoods";
import { isCustomRecipeId } from "./customRecipes";
import type { Meal, MealSlot } from "../types";

/** Chip ids stored in older `foodDislikes` / `foodLikes` lists. Custom terms are stored as typed text. */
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

/** ConnecTable curated staples used as the suggestion catalog. */
export const CURATED_FOOD_STAPLES = [
  "Chicken", "Cheese", "Chickpeas", "Chipotle", "Chocolate", "Chili", "Cherries", "Chia seeds", "Cucumber", "Carrot",
  "Coconut", "Corn", "Cinnamon", "Cilantro", "Curry", "Chives", "Cherry tomato", "Cheddar", "Cottage cheese", "Pasta",
  "Salmon", "Fruit", "Berries", "Blueberries", "Beans", "Tacos", "Rice", "Fish", "Seafood", "Spicy",
  "Mushrooms", "Onion", "Tomato", "Avocado", "Broccoli", "Eggs", "Beef", "Lentils", "Soup", "Pork",
  "Pizza", "Yogurt", "Tofu", "Peppers", "Garlic", "Spinach", "Peanuts", "Potato", "Shrimp", "Basil",
  "Honey", "Quinoa", "Milk", "Banana", "Zucchini", "Almond", "Pineapple", "Oats", "Eggplant", "Green beans",
  "Mango", "Ginger", "Kale", "Orange", "Apple", "Grapes", "Walnuts", "Cod", "Squash", "Strawberry",
  "Pumpkin", "Lemon", "Kiwi", "Lime",
] as const;

export const DEFAULT_LIKE_CHIPS = ["Chicken", "Pasta", "Salmon", "Tacos", "Fruit", "Rice", "Pizza", "Soup", "Eggs", "Beans"] as const;
export const DEFAULT_DISLIKE_CHIPS = ["Mushrooms", "Onion", "Fish", "Spicy", "Tomato", "Beef", "Cilantro", "Tofu", "Shrimp", "Broccoli"] as const;

export const MAX_PREFS = 40;
export const MAX_PREF_LEN = 64;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word match so "egg" hits eggs and "ham" does not hit hamburger. */
function hasKeyword(haystack: string, keyword: string): boolean {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return false;
  if (needle.includes(" ")) return haystack.includes(needle);
  return new RegExp(`(?:^|[^a-z])${escapeRegExp(needle)}(?:e?s)?(?:$|[^a-z])`).test(haystack);
}

/** Legacy search text kept so older chip ids still match the same meals. */
export function mealSearchText(meal: Meal): string {
  return [meal.name, meal.slot, ...(meal.alsoFits ?? []), ...meal.tags, ...meal.ingredients.map((i) => i.name), ...meal.steps]
    .join(" ")
    .toLowerCase();
}

/**
 * ConnecTable `ot`: NFD accent strip, lowercase, garbanzo/chick-pea synonyms, then a light singularizer.
 * Both the saved term and the meal search string go through this so hummus/asparagus still match.
 */
export function normalizeFoodTerm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\b(?:garbanzos?(?:[ -]+beans?)?|chick[ -]+peas?)\b/g, "chickpea")
    .replace(/\b(\w+)ies\b/g, "$1y")
    .replace(/\b(\w+)oes\b/g, "$1o")
    .replace(/(\w{3,})s\b/g, "$1");
}

const MEAL_SEARCH_CACHE = new WeakMap<Meal, string>();

/** Precomputed normalized `[name, tags, ingredients]` string used by the ConnecTable matcher. */
export function normalizedMealSearchText(meal: Meal): string {
  const cached = MEAL_SEARCH_CACHE.get(meal);
  if (cached) return cached;
  const allergens = "allergens" in meal && Array.isArray((meal as Meal & { allergens?: unknown }).allergens)
    ? ((meal as Meal & { allergens: string[] }).allergens)
    : [];
  const text = normalizeFoodTerm(
    [meal.name, ...meal.tags, ...allergens, ...meal.ingredients.map((ingredient) => ingredient.name)].join(" "),
  );
  MEAL_SEARCH_CACHE.set(meal, text);
  return text;
}

export function mealMatchesNormalizedTerm(meal: Meal, term: string): boolean {
  const needle = normalizeFoodTerm(term);
  return !!needle && normalizedMealSearchText(meal).includes(needle);
}

const NOT_PORK = /\b(turkey|chicken|beef|vegan|vegetarian|plant[- ]based)\b/i;
/** Turkey bacon and chicken sausage are fine for somebody who avoids pork. Each food is read on its own. */
const isPork = (food: string): boolean =>
  hasKeyword(food, "pork") || (["bacon", "ham", "sausage"].some((word) => hasKeyword(food, word)) && !NOT_PORK.test(food));

function matchesDislikeChip(meal: Meal, chip: DislikeChipId, text: string): boolean {
  if (chip === "pork") {
    return meal.tags.includes("contains_pork") || [meal.name, ...meal.ingredients.map((i) => i.name)].some((food) => isPork(food.toLowerCase()));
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

export function parseFoodEntries(raw: string): string[] {
  return raw.split(",").map((part) => part.trim()).filter(Boolean);
}

export function sameFoodTerm(a: string, b: string): boolean {
  return normalizeFoodTerm(a) === normalizeFoodTerm(b);
}

function catalogTerms(meals: readonly Meal[] = MEALS): string[] {
  const raw = [
    ...CURATED_FOOD_STAPLES,
    ...meals.flatMap((meal) => [...meal.tags, ...meal.ingredients.map((ingredient) => ingredient.name)]),
    ...meals.map((meal) => meal.name),
  ];
  const unique = new Map<string, string>();
  for (const term of [...raw].reverse()) {
    if (!term || term.length > MAX_PREF_LEN) continue;
    const key = normalizeFoodTerm(term);
    if (!key || unique.has(key)) continue;
    unique.set(key, term);
  }
  return [...unique.values()].reverse().filter((term) => meals.some((meal) => mealMatchesNormalizedTerm(meal, term)));
}

export const foodPrefCatalog: () => readonly string[] = fromLibrary(() => catalogTerms());

/** Up to 10 prefix-matched suggestions, excluding anything already saved in likes or dislikes. */
export function foodSuggestions(
  query: string,
  field: "likes" | "dislikes",
  saved: readonly string[],
): string[] {
  const defaults = field === "likes" ? DEFAULT_LIKE_CHIPS : DEFAULT_DISLIKE_CHIPS;
  const pool = [...new Set([...defaults, ...foodPrefCatalog()])].filter(
    (term) => !saved.some((item) => sameFoodTerm(item, term)),
  );
  const needle = normalizeFoodTerm(query);
  return (needle ? pool.filter((term) => normalizeFoodTerm(term).startsWith(needle)) : pool).slice(0, 10);
}

export function canonicalFoodTerm(raw: string, catalog: readonly string[] = foodPrefCatalog()): string {
  const trimmed = raw.trim().slice(0, MAX_PREF_LEN);
  return catalog.find((term) => sameFoodTerm(term, trimmed)) ?? trimmed;
}

export function normalizeFoodPrefList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const value = raw.trim().slice(0, MAX_PREF_LEN);
    if (!value) continue;
    const key = normalizeFoodTerm(value) || value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= MAX_PREFS) break;
  }
  return out;
}

export function isFoodPrefList(ids: unknown): boolean {
  if (!Array.isArray(ids) || ids.length > MAX_PREFS) return false;
  return ids.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= MAX_PREF_LEN);
}

/** Add comma-separated terms to one list and drop normalized matches from the other. */
export function applyFoodPrefAdd(
  likes: readonly string[],
  dislikes: readonly string[],
  field: "likes" | "dislikes",
  raw: string,
): { likes: string[]; dislikes: string[] } {
  const current = field === "likes" ? [...likes] : [...dislikes];
  const other = field === "likes" ? [...dislikes] : [...likes];
  for (const entry of parseFoodEntries(raw)) {
    const next = canonicalFoodTerm(entry);
    if (!next || current.some((item) => sameFoodTerm(item, next))) continue;
    current.push(next);
  }
  const keptOther = other.filter((item) => !current.some((added) => sameFoodTerm(item, added)));
  const nextLikes = normalizeFoodPrefList(field === "likes" ? current : keptOther);
  const nextDislikes = normalizeFoodPrefList(field === "dislikes" ? current : keptOther);
  return { likes: nextLikes, dislikes: nextDislikes };
}

/** Planning a month asks the same question thousands of times. A meal object never changes, so neither does the answer. */
const DISLIKE_ANSWERS = new WeakMap<Meal, Map<string, boolean>>();
export function mealMatchesDislike(meal: Meal, dislike: string): boolean {
  let answers = DISLIKE_ANSWERS.get(meal);
  if (!answers) DISLIKE_ANSWERS.set(meal, (answers = new Map()));
  let answer = answers.get(dislike);
  if (answer === undefined) answers.set(dislike, (answer = readDislike(meal, dislike)));
  return answer;
}

function readDislike(meal: Meal, dislike: string): boolean {
  const key = dislike.trim().toLowerCase();
  if (!key) return false;
  if (avoids(key, normalizeFoodTerm(key), [meal.name, ...meal.ingredients.map((i) => i.name)])) return true;
  const text = mealSearchText(meal);
  if (DISLIKE_IDS.has(key)) return matchesDislikeChip(meal, key as DislikeChipId, text);
  return mealMatchesNormalizedTerm(meal, dislike);
}

export function mealIsDisliked(meal: Meal, foodDislikes: readonly string[] | undefined): boolean {
  return (foodDislikes ?? []).some((dislike) => mealMatchesDislike(meal, dislike));
}

export function mealMatchesLike(meal: Meal, like: string): boolean {
  const key = like.trim().toLowerCase();
  if (!key) return false;
  const text = mealSearchText(meal);
  if (LIKE_IDS.has(key)) return matchesLikeChip(meal, key as LikeChipId, text);
  return mealMatchesNormalizedTerm(meal, like);
}

export function mealLikeScore(meal: Meal, foodLikes: readonly string[] | undefined): number {
  return (foodLikes ?? []).reduce((score, like) => score + (mealMatchesLike(meal, like) ? 1 : 0), 0);
}

export function mealAllowedByPrefs(meal: Meal, foodDislikes: readonly string[] | undefined): boolean {
  if (isCustomRecipeId(meal.id)) return true;
  return !mealIsDisliked(meal, foodDislikes);
}

/** Which of the dislikes a meal goes against, as they were saved. */
export const dislikesIn = (meal: Meal, foodDislikes: readonly string[] | undefined): string[] =>
  (foodDislikes ?? []).filter((dislike) => mealMatchesDislike(meal, dislike));

/** "mushrooms", "eggs and dairy", "eggs, dairy, and nuts": for use in a sentence. */
export function nameDislikes(dislikes: readonly string[]): string {
  const names = dislikes.map((d) => (DISLIKE_CHIPS.find((c) => c.id === d.trim().toLowerCase())?.label ?? d.trim()).toLowerCase());
  if (names.length < 3) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

/** What the planner and swaps may pick. Stricter than the library, which always shows somebody their own recipes. */
export const mealIsPlannable = (meal: Meal, foodDislikes: readonly string[] | undefined): boolean =>
  !mealIsDisliked(meal, foodDislikes);

/** How many of the lightest meals can stand in for a snack. */
const LIGHTEST = 6;

/**
 * The meals a slot can be planned from. A disliked food is never one of them, so when little is left:
 * 1. fewer meals repeat more often (the planner does that by itself with a short list),
 * 2. then meals made for another slot come in, because portions are sized to the day anyway,
 * 3. then a neutral staple.
 * Empty only when the dislikes rule out everything.
 */
export function filterMealsForSlot(
  meals: Meal[],
  slotFits: (meal: Meal) => boolean,
  foodDislikes: readonly string[] | undefined,
  slot?: MealSlot,
  staples: readonly Meal[] = [],
): Meal[] {
  const allowed = meals.filter((meal) => mealIsPlannable(meal, foodDislikes));
  const fitting = allowed.filter(slotFits);
  if (fitting.length) return fitting;
  if (slot === "snack") {
    if (allowed.length) return [...allowed].sort((a, b) => a.calories - b.calories || a.id.localeCompare(b.id)).slice(0, LIGHTEST);
  } else {
    const filling = allowed.filter((meal) => meal.slot !== "snack");
    if (allowed.length) return filling.length ? filling : allowed;
  }
  return staples.filter((meal) => mealIsPlannable(meal, foodDislikes));
}

export function dislikeLabel(id: string): string {
  return DISLIKE_CHIPS.find((c) => c.id === id)?.label ?? id;
}

export function likeLabel(id: string): string {
  return LIKE_CHIPS.find((c) => c.id === id)?.label ?? id;
}

export function foodPrefLabel(id: string): string {
  return dislikeLabel(id) !== id ? dislikeLabel(id) : likeLabel(id);
}

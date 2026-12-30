import { MEALS } from "../data/meals";
import type { Meal } from "../types";
import {
  foodPrefLabel,
  mealMatchesDislike,
  mealMatchesLike,
  mealMatchesNormalizedTerm,
  sameFoodTerm,
} from "./foodPrefs";

export interface FoodPickerFood {
  /** Stable React key and saved id when this is a legacy chip. */
  id: string;
  label: string;
  /** Value written into likes/dislikes. Legacy chip ids stay unchanged. */
  saveAs: string;
  aliases: readonly string[];
}

export interface FoodPickerCategory {
  id: string;
  label: string;
  foods: readonly FoodPickerFood[];
}

function food(label: string, aliases: readonly string[] = [], saveAs = label): FoodPickerFood {
  return { id: saveAs, label, saveAs, aliases };
}

/**
 * Categorized picker foods. Every entry is derived from meals, ingredients, or
 * legacy chip ids that already match the meal database.
 */
export const FOOD_PICKER_CATEGORIES: readonly FoodPickerCategory[] = [
  {
    id: "proteins",
    label: "Proteins",
    foods: [
      food("Chicken", ["chicken"]),
      food("Turkey"),
      food("Beef", ["beef"]),
      food("Pork", ["Pork"], "pork"),
      food("Salmon"),
      food("Tuna"),
      food("Shrimp"),
      food("Cod"),
      food("Eggs", ["eggs"]),
      food("Edamame"),
    ],
  },
  {
    id: "dairy",
    label: "Dairy",
    foods: [
      food("Greek yogurt", ["greek_yogurt", "Greek Yogurt", "Yogurt"]),
      food("Cottage cheese"),
      food("Cheese"),
      food("Milk"),
      food("Feta"),
    ],
  },
  {
    id: "produce",
    label: "Produce",
    foods: [
      food("Berries", ["berry"]),
      food("Banana"),
      food("Apple"),
      food("Spinach"),
      food("Mushrooms", ["Mushroom"], "mushrooms"),
      food("Cucumber"),
      food("Tomato", ["Cherry tomato", "Tomatoes"]),
      food("Broccoli"),
      food("Avocado", ["avocado"]),
      food("Onion"),
      food("Peppers", ["Bell peppers"]),
      food("Carrots", ["Carrot"]),
      food("Celery"),
      food("Zucchini"),
      food("Lemon"),
      food("Lime"),
      food("Cabbage"),
      food("Potato", ["Potatoes"]),
      food("Salad"),
      food("Green beans"),
      food("Corn"),
    ],
  },
  {
    id: "pantry",
    label: "Pantry",
    foods: [
      food("Rice"),
      food("Pasta"),
      food("Oats"),
      food("Beans"),
      food("Chickpeas"),
      food("Tortilla"),
      food("Bread"),
      food("Peanut butter", ["Peanuts"]),
      food("Hummus"),
      food("Granola"),
      food("Honey"),
      food("Salsa"),
      food("Chia seeds"),
    ],
  },
  {
    id: "groups",
    label: "Groups",
    foods: [
      food("Fish & Seafood", ["fish_seafood", "seafood", "Seafood"], "fish_seafood"),
      food("Dairy", ["dairy"], "dairy"),
      food("Tofu & Soy", ["tofu_soy"], "tofu_soy"),
      food("Nuts", ["nuts"], "nuts"),
      food("Spicy", ["spicy"], "spicy"),
      food("Gluten", ["gluten"], "gluten"),
      food("Bowls & Tacos", ["bowls_tacos", "Tacos"], "bowls_tacos"),
      food("No-Cook / Fast", ["no_cook"], "no_cook"),
      food("Sweet Breakfasts", ["sweet_breakfasts"], "sweet_breakfasts"),
    ],
  },
];

type PrefField = "likes" | "dislikes";

/** How many chips a list shows before "Show all". */
export const COMMON_FOODS = 10;
const COMMON_FIRST: Record<PrefField, readonly string[]> = {
  dislikes: ["gluten", "dairy", "nuts", "fish_seafood", "pork", "mushrooms", "Eggs", "tofu_soy", "spicy", "Beef"],
  likes: ["Chicken", "Beef", "Salmon", "Shrimp", "Eggs", "Pasta", "Rice", "Potato", "Berries", "bowls_tacos"],
};
/** Ways of eating, not foods: avoiding one would leave out no meal. */
const ONLY_LIKED: readonly string[] = ["bowls_tacos", "no_cook", "sweet_breakfasts"];
/** Things people leave out. As a favorite, "Gluten" is nearly always a slip. */
const ONLY_AVOIDED: readonly string[] = ["gluten", "dairy", "nuts", "tofu_soy", "spicy"];

const ALL_FOODS = FOOD_PICKER_CATEGORIES.flatMap((category) => [...category.foods]);
function listFor(field: PrefField): FoodPickerFood[] {
  const hidden = field === "likes" ? ONLY_AVOIDED : ONLY_LIKED;
  const first = COMMON_FIRST[field];
  const rank = (item: FoodPickerFood) => (first.includes(item.id) ? first.indexOf(item.id) : first.length);
  return ALL_FOODS.filter((item) => !hidden.includes(item.id))
    // The likes matcher knows this one as "seafood".
    .map((item) => (field === "likes" && item.id === "fish_seafood" ? { ...item, saveAs: "seafood" } : item))
    .sort((a, b) => rank(a) - rank(b));
}
const LISTS: Record<PrefField, FoodPickerFood[]> = { likes: listFor("likes"), dislikes: listFor("dislikes") };

/** The chips one list offers, the common ones first. */
export const foodPickerFoods = (field: PrefField): readonly FoodPickerFood[] => LISTS[field];

/** What to show before anything is typed: the common foods, and everything already chosen. */
export function openingFoods(field: PrefField, saved: readonly string[], all: boolean): readonly FoodPickerFood[] {
  return all ? LISTS[field] : LISTS[field].filter((item, i) => i < COMMON_FOODS || listHasPickerFood(saved, item));
}

export function savedMatchesPickerFood(saved: string, item: FoodPickerFood): boolean {
  if (saved === item.id || saved === item.saveAs) return true;
  if (sameFoodTerm(saved, item.label) || sameFoodTerm(saved, item.saveAs)) return true;
  return item.aliases.some((alias) => saved === alias || sameFoodTerm(saved, alias));
}

export function listHasPickerFood(saved: readonly string[], item: FoodPickerFood): boolean {
  return saved.some((value) => savedMatchesPickerFood(value, item));
}

export function pickerFoodMatchesMeal(meal: Meal, item: FoodPickerFood): boolean {
  return (
    mealMatchesLike(meal, item.saveAs) ||
    mealMatchesDislike(meal, item.saveAs) ||
    mealMatchesNormalizedTerm(meal, item.label) ||
    mealMatchesNormalizedTerm(meal, item.saveAs)
  );
}

export function pickerFoodMatchesMealDb(item: FoodPickerFood, meals: readonly Meal[] = MEALS): boolean {
  return meals.some((meal) => pickerFoodMatchesMeal(meal, item));
}

export function extraSavedFoods(saved: readonly string[], field: PrefField): FoodPickerFood[] {
  const catalog = foodPickerFoods(field);
  return saved
    .filter((value) => !catalog.some((item) => savedMatchesPickerFood(value, item)))
    .map((value) => food(foodPrefLabel(value), [value], value));
}

export function foodPickerQueryMatch(item: FoodPickerFood, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [item.label, item.saveAs, item.id, ...item.aliases].join(" ").toLowerCase();
  return hay.includes(needle) || sameFoodTerm(item.label, query);
}

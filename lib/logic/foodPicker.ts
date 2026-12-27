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
      food("Salmon"),
      food("Tuna"),
      food("Shrimp"),
      food("Cod"),
      food("Eggs", ["eggs"]),
      food("Tofu"),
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
      food("Pineapple"),
      food("Cabbage"),
      food("Potato", ["Potatoes"]),
      food("Sweet potato"),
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
      food("Crackers"),
      food("Rice cakes"),
      food("Almonds", ["Almond"]),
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

export function foodPickerFoods(): FoodPickerFood[] {
  return FOOD_PICKER_CATEGORIES.flatMap((category) => [...category.foods]);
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

export function extraSavedFoods(saved: readonly string[]): FoodPickerFood[] {
  const catalog = foodPickerFoods();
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

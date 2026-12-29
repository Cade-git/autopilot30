import type { DietPreference, Meal } from "../types";
import type { ParsedRecipeDraft } from "./customRecipes";
import { dislikeLabel, mealMatchesDislike } from "./foodPrefs";

export interface RecipeWarning {
  text: string;
  swap?: string;
}

const MEAT = /\b(chicken|turkey|beef|steak|pork|bacon|ham|sausage|lamb|veal|duck|prosciutto|salami|pepperoni|chorizo|brisket|salmon|tuna|shrimp|cod|tilapia|fish|crab|lobster|scallops?|anchov(?:y|ies)|gelatin)\b/i;
const PORK = /\b(pork|bacon|ham|prosciutto|pancetta|chorizo|lard|pepperoni|salami)\b/i;
const PLANT_BASED = /\b(vegan|vegetarian|plant[- ]based|meatless|meat[- ]free|tofu|impossible|beyond)\b/i;
const NOT_PORK = /\b(turkey|chicken|beef|vegan|vegetarian|plant[- ]based)\b/i;
const OVEN_OR_STOVE = /\b(oven|bake|roast|broil|grill|skillet|frying pan|saucepan|saut[eé]|simmer|stovetop|air fryer)\b/i;

/** First word that fits is offered, unless the person avoids that too. */
const SWAPS: [RegExp, string[]][] = [
  [/\bmushroom/i, ["zucchini", "eggplant"]],
  [/\b(salmon|tuna|shrimp|cod|tilapia|fish|crab|lobster|scallop|anchov)/i, ["chicken breast", "tofu"]],
  [/\b(pork|bacon|ham|sausage|prosciutto|pancetta|chorizo)\b/i, ["turkey", "smoked tofu"]],
  [/\b(beef|steak|lamb|veal|brisket)\b/i, ["ground turkey", "lentils"]],
  [/\b(chicken|turkey|duck)\b/i, ["tofu", "chickpeas"]],
  [/\b(tofu|tempeh|edamame)\b/i, ["chicken breast", "chickpeas"]],
  [/\bavocado/i, ["hummus"]],
  [/\bcilantro/i, ["parsley"]],
  [/\bbroccoli/i, ["green beans"]],
  [/\btomato/i, ["roasted red pepper"]],
  [/\bonion/i, ["celery"]],
];

const asMeal = (recipe: Pick<ParsedRecipeDraft, "title" | "slot" | "ingredients">, names = recipe.ingredients): Meal => ({
  id: "draft", name: recipe.title, slot: recipe.slot, prepMinutes: 20, calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0,
  tags: [], ingredients: names, steps: [], emoji: "",
});

/** Things to know before saving. They never stop anyone from saving, and they are not an allergy check. */
export function recipeWarnings(
  recipe: Pick<ParsedRecipeDraft, "title" | "slot" | "ingredients" | "steps">,
  dislikes: readonly string[] | undefined,
  diet: DietPreference,
): RecipeWarning[] {
  const avoided = dislikes ?? [];
  const okFood = (name: string) => {
    const meal = asMeal({ title: "", slot: recipe.slot, ingredients: [{ name, qty: 1, unit: "count", aisle: "pantry_frozen" }] });
    if (avoided.some((dislike) => mealMatchesDislike(meal, dislike))) return false;
    if (diet === "vegetarian") return !MEAT.test(name);
    return diet !== "no_pork" || !PORK.test(name);
  };
  const swapFor = (name: string): { swap?: string } => {
    const swap = SWAPS.find(([food]) => food.test(name))?.[1].find(okFood);
    return swap ? { swap: `Try ${swap} instead.` } : {};
  };

  const warnings: RecipeWarning[] = [];
  const dieted = new Set<string>();
  for (const { name } of recipe.ingredients) {
    const lower = name.toLowerCase();
    if (diet === "vegetarian" && MEAT.test(name) && !PLANT_BASED.test(name) && !dieted.has(lower)) {
      dieted.add(lower);
      warnings.push({ text: `Contains ${lower} (you eat vegetarian)`, ...swapFor(name) });
    } else if (diet === "no_pork" && PORK.test(name) && !NOT_PORK.test(name) && !dieted.has(lower)) {
      dieted.add(lower);
      warnings.push({ text: `Contains ${lower} (you avoid pork)`, ...swapFor(name) });
    }
  }
  for (const dislike of avoided) {
    const label = dislikeLabel(dislike).toLowerCase();
    const hit = recipe.ingredients.find((ingredient) => mealMatchesDislike(asMeal({ ...recipe, title: "" }, [ingredient]), dislike));
    if (!hit && !mealMatchesDislike(asMeal(recipe, []), dislike)) continue;
    if (hit && dieted.has(hit.name.toLowerCase())) continue;
    const name = hit && !hit.name.toLowerCase().includes(label) ? hit.name.toLowerCase() : label;
    const what = `Contains ${name} (${name === label ? "" : `${label} is `}on your dislikes)`;
    if (!warnings.some((w) => w.text === what)) warnings.push({ text: what, ...(hit ? swapFor(hit.name) : {}) });
  }
  if (diet === "microwave_only" && recipe.steps.some((step) => OVEN_OR_STOVE.test(step))) {
    warnings.push({ text: "Uses an oven or stove (your plan is microwave only)" });
  }
  return warnings.slice(0, 8);
}

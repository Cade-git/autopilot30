import type { DietPreference, Meal } from "../types";
import type { ParsedRecipeDraft } from "./customRecipes";
import { dislikeLabel, mealMatchesDislike, normalizeFoodTerm } from "./foodPrefs";

export interface RecipeWarning {
  text: string;
  swap?: string;
}

const SEAFOOD = "fish|seafood|salmon|tuna|shrimp|prawn|cod|tilapia|halibut|haddock|trout|snapper|mahi[- ]mahi|sea ?bass|swordfish|sardine|mackerel|herring|catfish|clam|mussel|oyster(?! mushroom)|squid|calamari|octopus|crab|lobster|crayfish|crawfish|scallop|anchov(?:y|ie)|caviar|surimi";
const PORK_FOODS = "pork|bacon|ham|sausage|prosciutto|pancetta|guanciale|chorizo|lard|pepperoni|salami|mortadella|bratwurst|kielbasa|soppressata|frankfurter|hot dog(?! buns?)";
const BEEF_FOODS = "beef|steak|brisket|sirloin|rib-?eye|ground chuck|hamburger(?! buns?)|pastrami";
const foods = (list: string) => new RegExp(`\\b(?:${list})(?:e?s)?\\b`, "i");
const MEAT = foods(`chicken|turkey|${BEEF_FOODS}|${PORK_FOODS}|${SEAFOOD}|lamb|veal|venison|bison|mutton|rabbit|quail|duck|goose|poultry|meat|meatball|meatloaf|spare ?rib|short rib|back rib|gelatin|tallow`);
const PORK = foods(PORK_FOODS);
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

/** Words recipes use that EasyLean's own meals don't. Added to the usual match, for a person's own recipes only. */
const ALSO: [chip: string, typed: RegExp, foods: RegExp][] = [
  ["fish_seafood", /^(?:fish|seafood|shellfish)$/, foods(SEAFOOD)],
  ["pork", /^pork$/, PORK],
  ["beef", /^beef$/, foods(BEEF_FOODS)],
  ["nuts", /^nut$/, foods("almond|peanut|walnut|cashew|pecan|pistachio|hazelnut|macadamia|pine nut|brazil nut|praline|marzipan|nutella")],
  ["gluten", /^(?:gluten|wheat)$/, foods("(?<!(?:almond|coconut|rice|corn|chickpea|tapioca|cassava|gluten[- ]free|oat) )flour|bread|tortilla|pasta|bagel|pita|bun|cracker|spaghetti|macaroni|penne|linguine|fettuccine|lasagna|lasagne|orzo|rigatoni|ravioli|tortellini|gnocchi|(?<!rice )noodle|couscous|bulgur|barley|rye|seitan|panko|bread ?crumb|baguette|croissant|naan|ciabatta|sourdough|pie crust|puff pastry|phyllo|crouton")],
  ["dairy", /^dairy$/, foods("(?<!coconut )cream(?! of tartar)|half[- ]and[- ]half|buttermilk|ricotta|cheddar|mozzarella|parmesan|gruyere|brie|gouda|provolone|mascarpone|cr[eè]me fra[iî]che|ghee")],
  ["eggs", /^egg$/, foods("egg|yolk|mayonnaise|mayo|meringue")],
  ["tofu_soy", /^(?:tofu|soy)$/, foods("tofu|soy|soybean|edamame|tempeh|miso|tamari")],
  ["mushrooms", /^mushroom$/, foods("mushroom|shiitake|portobello|portabella|cremini|porcini|chanterelle")],
  ["spicy", /^spicy$/, foods("cayenne|chipotle|red pepper flake|chil[ei]|chilli|jalape[nñ]o|habanero|serrano|gochujang|harissa|hot sauce|sriracha")],
  ["avocado", /^avocado$/, foods("avocado|guacamole")],
];
function hasDislike(meal: Meal, dislike: string): boolean {
  if (mealMatchesDislike(meal, dislike)) return true;
  const term = normalizeFoodTerm(dislike);
  const more = ALSO.find(([chip, typed]) => chip === dislike || typed.test(term));
  if (!more) return false;
  return [meal.name, ...meal.ingredients.map((i) => i.name)].some((name) => more[2].test(name) && !(more[0] === "pork" && NOT_PORK.test(name)));
}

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
    if (avoided.some((dislike) => hasDislike(meal, dislike))) return false;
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
    const hit = recipe.ingredients.find((ingredient) => hasDislike(asMeal({ ...recipe, title: "" }, [ingredient]), dislike));
    if (!hit && !hasDislike(asMeal(recipe, []), dislike)) continue;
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

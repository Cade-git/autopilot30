import { ALLERGENS, type Allergen } from "../data/recipeFacts";
import type { Meal } from "../types";
import { mealMatchesNormalizedTerm, normalizeFoodTerm } from "./foodPrefs";

export type { Allergen } from "../data/recipeFacts";
export { ALLERGENS } from "../data/recipeFacts";

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  peanuts: "Peanuts",
  tree_nuts: "Tree nuts",
  dairy: "Dairy",
  eggs: "Eggs",
  wheat: "Wheat / gluten",
  soy: "Soy",
  fish: "Fish",
  shellfish: "Shellfish",
  sesame: "Sesame",
};

export const LABEL_NOTE =
  "Always check labels. Brands change recipes, and we can't see what's in the package or your kitchen. If a reaction could be serious, check every ingredient yourself.";
export const RESTAURANT_NOTE =
  "We can't confirm restaurant ingredients, so we don't suggest orders while you have allergies saved. Check the restaurant's own allergen guide.";

export const MAX_CUSTOM_ALLERGENS = 20;
const MAX_LEN = 40;

export interface AllergyList {
  allergies: readonly Allergen[];
  customAllergens: readonly string[];
}

export const hasAllergies = (list: AllergyList | null | undefined): boolean =>
  !!list && (list.allergies.length > 0 || list.customAllergens.length > 0);

/**
 * Finds allergens in words, for the person's own recipes and typed-in allergies. It leans toward blocking:
 * a false alarm hides a meal, a miss could hurt somebody.
 */
const WORDS: Record<Allergen, RegExp> = {
  peanuts: /pea-?\s?nuts?|groundnuts?|satay|pad thai|trail mix|granola|\bpb2?\b|\bpbj\b/,
  tree_nuts:
    /\bnuts?\b|\bnutty\b|almond|walnut|pecan|cashew|pistachio|hazelnut|filbert|macadamia|pine ?nut|praline|marzipan|nutella|frangipane|amaretto|gianduja|pesto|trail mix|granola|baklava|nougat/,
  dairy:
    /milk|cheese|yogh?urt|butter|cream|whey|casein|lactose|\bghee\b|ranch|alfredo|feta|mozzarella|parmesan|parmigiano|parm\b|pecorino|romano|cheddar|ricotta|paneer|custard|queso|kefir|\bcurds?\b|half[- ]and[- ]half|chocolate|protein (powder|shake|bar)|provolone|gouda|\bbrie\b|mascarpone|gruyere|havarti|halloumi|burrata|colby|jack\b|tzatziki|bechamel|dairy|pesto|caesar|gelato|pudding|latte/,
  eggs: /\beggs?\b|eggnog|egg[- ]?whites?|\byolks?\b|albumen|mayo|meringue|aioli|hollandaise|ranch|caesar|custard|quiche|frittata|omelet|breaded|meatball|meatloaf|tartar sauce|brioche|challah|marshmallow|carbonara|pancake|waffle|french toast|cake|cookie|muffin|brownie/,
  wheat:
    /wheat|gluten|flour|bread|tortilla|\bwraps?\b|pasta|noodle|cracker|\bbuns?\b|\brolls?\b|bagel|\bpita|\bnaan|couscous|barley|\brye\b|seitan|panko|cereal|granola|\boats?\b|oatmeal|soy sauce|teriyaki|hoisin|\broux\b|pizza|spaghetti|macaroni|lasagn|ramen|udon|croissant|muffin|pancake|waffle|\bcake|cookie|pastry|pie crust|\bbeer\b|\bmalt|bulgur|farro|spelt|semolina|durum|kamut|biscuit|dumpling|wonton|orzo|penne|linguine|fettuccine|rigatoni|rotini|ravioli|gnocchi|meatball|meatloaf|crouton|toast|gravy|pretzel|stuffing|graham|phyllo|triticale|burrito|quesadilla|sandwich|brownie|crepe/,
  soy: /\bsoy|tofu|edamame|tempeh|\bmiso\b|teriyaki|natto|tamari|hoisin|\bponzu|protein (powder|shake|bar)|vegetable oil|lecithin|\btvp\b|textured vegetable|okara/,
  fish: /\bfish|salmon|tuna|\bcod\b|tilapia|halibut|trout|anchov|sardine|mackerel|\bbass\b|snapper|mahi|haddock|pollock|catfish|worcestershire|caesar|surimi|flounder|\bsole\b|swordfish|herring|caviar|\broe\b|grouper|\bahi\b|branzino|perch|walleye|\blox\b|\beel\b|monkfish|dashi|bonito|barramundi|whitefish/,
  shellfish: /shell ?fish|shrimp|prawn|\bcrabs?\b|crabmeat|lobster|crawfish|crayfish|scallop|\bclams?\b|mussel|oyster|squid|calamari|octopus|scampi|langoustine|cockle|conch|abalone|\bkrill\b|cioppino|seafood/,
  sesame: /sesame|tahini|hummus|houmous|halva|everything (bagel|seasoning)|za'?atar|furikake|gomasio|\bbenne\b|falafel|baba gh?anou/,
};

/** Words that look like an allergen but are not that one. */
const CLEARED: Record<Allergen, RegExp> = {
  peanuts: /$^/g,
  tree_nuts: /nutmeg|coconut|butternut|dough ?nuts?|water chestnuts?|pea-?\s?nuts?|tiger nuts?|ground ?nuts?|nutrition\w*/g,
  dairy: /(peanut|almond|cashew|nut|apple|sunflower seed|sunflower|cocoa|shea) butter|butternut|butter ?beans?|butter lettuce|cream of tartar|(coconut|almond|oat|soy|rice|cashew) (milk|cream|yogurt)|(dairy|lactose)-free \w+/g,
  eggs: /egg ?plant|rice cakes?|egg-free \w+/g,
  wheat: /(corn|rice|almond|coconut|tapioca|chickpea|cassava|oat) flour|corn ?bread mix|corn tortillas?|rice noodles?|rice cakes?|gluten-free(,)?( [a-z]+){1,2}|buckwheat|lettuce wraps?/g,
  soy: /soy-free \w+/g,
  fish: /$^/g,
  shellfish: /$^/g,
  sesame: /$^/g,
};

/** Milk and nut milks clear "dairy" but still carry their own nut or soy, which the other patterns find. */
export function allergensInText(text: string): Allergen[] {
  const plain = text.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ");
  return ALLERGENS.filter((a) => WORDS[a].test(plain.replace(CLEARED[a], " ")));
}

const isCustomRecipe = (meal: Meal) => meal.id.startsWith("cr-");
const mealText = (meal: Meal) => [meal.name, ...meal.ingredients.map((i) => i.name)].join(" | ");

/** Built-in recipes carry reviewed tags. Anything else is read word by word. */
export function mealAllergens(meal: Meal): Allergen[] {
  return meal.allergenTags ?? allergensInText(mealText(meal));
}

/** Which of this person's allergies rule the meal out. Empty means nothing we know of. */
export function allergyReasons(meal: Meal, list: AllergyList | null | undefined): string[] {
  if (!list || !hasAllergies(list)) return [];
  const tags = mealAllergens(meal);
  const reasons = list.allergies.filter((a) => tags.includes(a)).map((a) => ALLERGEN_LABEL[a]);
  const names = [meal.name, ...meal.ingredients.map((i) => i.name)].map((name) => ` ${normalizeFoodTerm(name)} `);
  for (const term of list.customAllergens) {
    const plain = normalizeFoodTerm(term);
    if (!plain) continue;
    const group = allergensInText(term);
    if (group.some((a) => tags.includes(a)) || names.some((name) => name.includes(plain)) || mealMatchesNormalizedTerm(meal, term)) {
      reasons.push(term);
    }
  }
  // A recipe with no ingredients can't be checked.
  if (!reasons.length && isCustomRecipe(meal) && !meal.ingredients.length) reasons.push("No ingredients listed to check");
  return reasons;
}

export const isSafeMeal = (meal: Meal, list: AllergyList | null | undefined) => allergyReasons(meal, list).length === 0;
export const safeMeals = (meals: readonly Meal[], list: AllergyList | null | undefined): Meal[] =>
  hasAllergies(list) ? meals.filter((m) => isSafeMeal(m, list)) : [...meals];

export const isAllergen = (v: unknown): v is Allergen => ALLERGENS.includes(v as Allergen);

export function normalizeCustomAllergens(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const raw of v) {
    if (typeof raw !== "string") continue;
    for (const part of raw.split(",")) {
      const term = part.trim().replace(/\s+/g, " ").slice(0, MAX_LEN);
      if (term && normalizeFoodTerm(term) && !out.some((t) => normalizeFoodTerm(t) === normalizeFoodTerm(term))) out.push(term);
    }
  }
  return out.slice(0, MAX_CUSTOM_ALLERGENS);
}

/** Known names only, in a fixed order. */
export const normalizeAllergies = (v: unknown): Allergen[] => (Array.isArray(v) ? ALLERGENS.filter((a) => v.includes(a)) : []);

export const isAllergyList = (v: unknown) => Array.isArray(v) && v.length <= ALLERGENS.length && v.every(isAllergen) && new Set(v).size === v.length;
export const isCustomAllergenList = (v: unknown) =>
  Array.isArray(v) && v.length <= MAX_CUSTOM_ALLERGENS && v.every((t) => typeof t === "string" && t.trim().length > 0 && t.length <= MAX_LEN);

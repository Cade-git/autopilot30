/**
 * Allergen and cost facts for the built-in recipes.
 *
 * Every ingredient used in lib/data/meals.ts has one line here. `contains` is what the food is made of.
 * `may` is what many brands add, so it depends on the label: we could not tag those with confidence, and
 * they are blocked just like `contains`. A test fails when an ingredient has no line, and
 * docs/allergen-review.md lists every recipe with a `may` for a person to check.
 */
export const ALLERGENS = ["peanuts", "tree_nuts", "dairy", "eggs", "wheat", "soy", "fish", "shellfish", "sesame"] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** 1 = budget staple, 2 = middle, 3 = pricier (mostly fish, shrimp and beef). */
export type CostTier = 1 | 2 | 3;

interface Fact { contains?: Allergen[]; may?: Allergen[] }
const none: Fact = {};

export const INGREDIENT_ALLERGENS: Record<string, Fact> = {
  // Dairy and eggs
  "Plain nonfat Greek yogurt": { contains: ["dairy"] },
  "Greek yogurt cup (5.3 oz)": { contains: ["dairy"] },
  "Low-fat cottage cheese": { contains: ["dairy"] },
  "Shredded cheese": { contains: ["dairy"] },
  "Shredded Mexican cheese": { contains: ["dairy"] },
  "String cheese": { contains: ["dairy"] },
  Feta: { contains: ["dairy"] },
  Milk: { contains: ["dairy"] },
  Eggs: { contains: ["eggs"] },
  "Liquid egg whites": { contains: ["eggs"] },
  "Pre-peeled hard-boiled eggs": { contains: ["eggs"] },
  // Protein powder and shakes vary a lot by brand
  "Vanilla protein powder": { contains: ["dairy"], may: ["soy", "eggs", "wheat", "peanuts", "tree_nuts"] },
  "Chocolate protein powder": { contains: ["dairy"], may: ["soy", "eggs", "wheat", "peanuts", "tree_nuts"] },
  "Ready-to-drink protein shake": { contains: ["dairy"], may: ["soy", "peanuts", "tree_nuts"] },
  // Meat and deli
  "Chicken breast": none,
  "Lean ground beef (93%)": none,
  "Lean ground turkey (93%)": none,
  "Rotisserie chicken": { may: ["soy", "wheat", "dairy"] },
  "Canned chicken": { may: ["soy"] },
  "Deli turkey breast": { may: ["soy", "wheat", "dairy"] },
  "Frozen grilled chicken strips": { may: ["soy", "wheat", "dairy"] },
  "Frozen breaded chicken tenders": { contains: ["wheat"], may: ["eggs", "dairy", "soy"] },
  "Frozen turkey meatballs": { contains: ["wheat"], may: ["eggs", "dairy", "soy"] },
  "Pre-cooked turkey sausage links": { may: ["soy", "wheat", "dairy"] },
  "Pre-cooked chicken sausage links": { may: ["soy", "wheat", "dairy"] },
  "Turkey jerky": { contains: ["soy"], may: ["wheat"] },
  // Fish and shellfish
  "Tuna pouch (5 oz)": { contains: ["fish"], may: ["soy"] },
  "Salmon fillet or pouch": { contains: ["fish"] },
  "Smoked salmon": { contains: ["fish"] },
  "Cod fillet": { contains: ["fish"] },
  "Frozen cooked shrimp": { contains: ["shellfish"] },
  // Soy
  "Extra-firm tofu": { contains: ["soy"] },
  "Frozen shelled edamame": { contains: ["soy"] },
  "Soy sauce": { contains: ["soy", "wheat"] },
  "Teriyaki sauce": { contains: ["soy", "wheat"], may: ["sesame"] },
  // Nuts and seeds
  "Peanut butter": { contains: ["peanuts"], may: ["tree_nuts"] },
  Almonds: { contains: ["tree_nuts"], may: ["peanuts"] },
  Hummus: { contains: ["sesame"], may: ["soy"] },
  "Everything bagel seasoning": { contains: ["sesame"], may: ["wheat"] },
  "Chia seeds": none,
  // Bread, grains and snacks
  "High-protein tortilla": { contains: ["wheat"], may: ["soy", "dairy", "eggs", "sesame"] },
  "Whole-wheat tortilla": { contains: ["wheat"], may: ["soy", "dairy", "sesame"] },
  "Whole-wheat bread": { contains: ["wheat"], may: ["soy", "dairy", "eggs", "sesame", "tree_nuts"] },
  "Whole-grain crackers": { contains: ["wheat"], may: ["soy", "dairy", "sesame"] },
  "Protein or whole-wheat pasta": { contains: ["wheat"], may: ["eggs", "soy"] },
  "Corn tortillas": { may: ["wheat"] },
  Granola: { may: ["peanuts", "tree_nuts", "wheat", "soy", "dairy", "sesame"] },
  "Rolled oats": { may: ["wheat"] },
  "Rice cakes": { may: ["sesame", "wheat"] },
  "Microwave rice cup": { may: ["soy"] },
  // Sauces and seasonings
  "Light mayo": { contains: ["eggs"], may: ["soy"] },
  "Ranch dressing": { contains: ["dairy", "eggs"], may: ["soy", "fish"] },
  "Greek dressing": { may: ["dairy", "eggs", "soy", "fish"] },
  "Marinara sauce": { may: ["dairy", "soy"] },
  "Barbecue sauce": { may: ["soy", "wheat", "fish"] },
  "Buffalo sauce": { may: ["dairy", "soy"] },
  "Fajita seasoning": { may: ["wheat", "soy"] },
  "Curry powder": { may: ["wheat"] },
  Salsa: none,
  Honey: none,
  "Olive oil": none,
  Cinnamon: none,
  Turmeric: none,
  "Garlic powder": none,
  "Sea salt": none,
  // Produce, beans and plain frozen vegetables
  "Mixed berries": none,
  Banana: none,
  Apple: none,
  "Pineapple chunks": none,
  Lemon: none,
  Lime: none,
  Avocado: none,
  Spinach: none,
  "Bagged salad": none,
  "Shredded cabbage slaw": none,
  Celery: none,
  Cucumber: none,
  "Cherry tomatoes": none,
  "Baby carrots": none,
  "Bell peppers": none,
  Onion: none,
  Zucchini: none,
  "Baby potatoes": none,
  "Sweet potato": none,
  "Black beans": none,
  Chickpeas: none,
  "Frozen broccoli": none,
  "Frozen green beans": none,
  "Frozen peas & carrots": none,
  "Frozen steam-in-bag vegetables": none,
  "Frozen stir-fry vegetables": { may: ["soy"] },
};

const TIER_1 = "m02 m04 m05 m08 m09 m10 m12 m17 m20 m23 m24 m26 m28 m29 m30 m33 m35 m37 m42 m49 m50 m55 m57 m62 m65 m68".split(" ");
const TIER_3 = "m15 m18 m22 m43 m46 m56 m58 m61 m64 m66".split(" ");

export function costTierOf(mealId: string): CostTier {
  return TIER_1.includes(mealId) ? 1 : TIER_3.includes(mealId) ? 3 : 2;
}

const inOrder = (found: ReadonlySet<Allergen>) => ALLERGENS.filter((a) => found.has(a));

/** What a recipe has for sure, and what depends on the brand. An unlisted ingredient could be anything. */
export function allergenFacts(ingredientNames: readonly string[]): { contains: Allergen[]; may: Allergen[]; unlisted: string[] } {
  const contains = new Set<Allergen>();
  const may = new Set<Allergen>();
  const unlisted: string[] = [];
  for (const name of ingredientNames) {
    const fact = INGREDIENT_ALLERGENS[name];
    if (!fact) {
      unlisted.push(name);
      ALLERGENS.forEach((a) => may.add(a));
      continue;
    }
    fact.contains?.forEach((a) => contains.add(a));
    fact.may?.forEach((a) => may.add(a));
  }
  contains.forEach((a) => may.delete(a));
  return { contains: inOrder(contains), may: inOrder(may), unlisted };
}

import type { Aisle, StoreAisle } from "./types";

/**
 * Typical US supermarket prices, store brands where people buy them. They only feed an estimate: the cost of what a
 * recipe uses, not of whole packages, so a jar of honey is not charged in full every week.
 */
interface Price {
  match: RegExp;
  aisle: StoreAisle;
  perOz: number; // dollars per ounce (fluid ounce for liquids)
  each?: number; // ounces in one piece, link, slice, pouch or bag
  cup?: number; // ounces in a cup, when it is not 8
}

/** First match wins, so the specific ones come first. */
const PRICES: Price[] = [
  // Frozen
  { match: /frozen.*(shrimp)/, aisle: "frozen", perOz: 0.65 },
  { match: /frozen.*(tenders|nuggets)/, aisle: "frozen", perOz: 0.4 },
  { match: /frozen.*(chicken|strips)/, aisle: "frozen", perOz: 0.5 },
  { match: /frozen.*meatball/, aisle: "frozen", perOz: 0.3, each: 1 },
  { match: /edamame/, aisle: "frozen", perOz: 0.2, cup: 5.5 },
  { match: /frozen.*(berr|fruit|mango)/, aisle: "frozen", perOz: 0.22, cup: 5 },
  { match: /frozen/, aisle: "frozen", perOz: 0.14, cup: 5, each: 12 },
  { match: /ice cream/, aisle: "frozen", perOz: 0.12 },
  // Shelf-stable things that sound like something else
  { match: /(canned|can of).*(chicken|salmon|tuna)/, aisle: "pantry", perOz: 0.35 },
  { match: /tuna/, aisle: "pantry", perOz: 0.4, each: 5 },
  { match: /jerky/, aisle: "pantry", perOz: 1.9 },
  { match: /(broth|stock|bouillon)/, aisle: "pantry", perOz: 0.07 },
  { match: /(peanut|almond|cashew|nut) butter/, aisle: "pantry", perOz: 0.2, cup: 9 },
  { match: /(almond|oat|soy|coconut) milk/, aisle: "dairy_eggs", perOz: 0.06 },
  { match: /(garlic|onion|chili|curry) powder/, aisle: "pantry", perOz: 1.3, cup: 4 },
  { match: /(tomato|marinara|pasta|pizza) (sauce|paste)|marinara|(canned|diced|crushed) tomato/, aisle: "pantry", perOz: 0.15, cup: 9 },
  { match: /(buffalo|hot|barbecue|bbq|teriyaki|soy|fish|worcestershire) sauce|sriracha/, aisle: "pantry", perOz: 0.2 },
  { match: /(cinnamon|turmeric|paprika|cumin|oregano|seasoning|black pepper|red pepper flakes|spice)/, aisle: "pantry", perOz: 1.3, cup: 4 },
  // Dairy & eggs
  { match: /egg whites/, aisle: "dairy_eggs", perOz: 0.17, cup: 8.6 },
  { match: /\beggs?\b/, aisle: "dairy_eggs", perOz: 0.17, each: 1.75 },
  { match: /yogurt cup/, aisle: "dairy_eggs", perOz: 0.23, each: 5.3 },
  { match: /yogurt/, aisle: "dairy_eggs", perOz: 0.16, each: 5.3 },
  { match: /cottage/, aisle: "dairy_eggs", perOz: 0.17 },
  { match: /protein shake/, aisle: "dairy_eggs", perOz: 0.2, each: 11 },
  { match: /string cheese/, aisle: "dairy_eggs", perOz: 0.38, each: 1 },
  { match: /feta|parmesan|goat cheese/, aisle: "dairy_eggs", perOz: 0.55, cup: 5 },
  { match: /cream cheese|sour cream/, aisle: "dairy_eggs", perOz: 0.2 },
  { match: /cheese|mozzarella|cheddar/, aisle: "dairy_eggs", perOz: 0.3, cup: 4, each: 0.75 },
  { match: /\bbutter\b(?! lettuce)/, aisle: "dairy_eggs", perOz: 0.3 },
  { match: /\bmilk\b|\bcream\b/, aisle: "dairy_eggs", perOz: 0.04, cup: 8.6 },
  // Meat & seafood
  { match: /smoked salmon/, aisle: "meat_deli", perOz: 1.6 },
  { match: /salmon/, aisle: "meat_deli", perOz: 0.8, each: 5 },
  { match: /shrimp|scallop/, aisle: "meat_deli", perOz: 0.65 },
  { match: /\bcod\b|tilapia|\bfish\b|halibut/, aisle: "meat_deli", perOz: 0.6, each: 5 },
  { match: /deli|sliced (turkey|ham)|\bham\b/, aisle: "meat_deli", perOz: 0.7, each: 1 },
  { match: /(turkey|breakfast) sausage/, aisle: "meat_deli", perOz: 0.4, each: 1 },
  { match: /sausage/, aisle: "meat_deli", perOz: 0.42, each: 3 },
  { match: /bacon/, aisle: "meat_deli", perOz: 0.45, each: 1 },
  { match: /rotisserie/, aisle: "meat_deli", perOz: 0.3 },
  { match: /ground (chicken|turkey)|turkey/, aisle: "meat_deli", perOz: 0.34 },
  { match: /chicken/, aisle: "meat_deli", perOz: 0.28, each: 6 },
  { match: /ground (beef|chuck)|\bbeef\b/, aisle: "meat_deli", perOz: 0.42 },
  { match: /steak|sirloin|lamb/, aisle: "meat_deli", perOz: 0.8, each: 6 },
  { match: /pork/, aisle: "meat_deli", perOz: 0.3, each: 6 },
  // Pantry & grains, before produce so "rice" or "bean" words land here
  { match: /protein powder|whey/, aisle: "pantry", perOz: 0.95 },
  { match: /rice cup/, aisle: "pantry", perOz: 0.3, each: 4.4 },
  { match: /rice cake/, aisle: "pantry", perOz: 0.55, each: 0.32 },
  { match: /\brice\b|quinoa|couscous/, aisle: "pantry", perOz: 0.1, cup: 6.5 },
  { match: /pasta|noodle|spaghetti|penne/, aisle: "pantry", perOz: 0.13, cup: 3.5 },
  { match: /\boats?\b|oatmeal/, aisle: "pantry", perOz: 0.12, cup: 3.2 },
  { match: /granola|cereal/, aisle: "pantry", perOz: 0.32, cup: 4 },
  { match: /corn tortilla/, aisle: "pantry", perOz: 0.13, each: 0.9 },
  { match: /high-protein (tortilla|wrap)|low-carb (tortilla|wrap)/, aisle: "pantry", perOz: 0.5, each: 1.5 },
  { match: /tortilla|\bwraps?\b|\bpita\b|\bnaan\b/, aisle: "pantry", perOz: 0.25, each: 1.7 },
  { match: /cracker|pretzel/, aisle: "pantry", perOz: 0.4, each: 0.12 },
  { match: /bread|\bbuns?\b|bagel|english muffin/, aisle: "pantry", perOz: 0.2, each: 1.5 },
  { match: /black beans|chickpea|kidney beans|pinto|lentil|garbanzo|white beans/, aisle: "pantry", perOz: 0.07, cup: 8.5 },
  { match: /chia|flax|hemp/, aisle: "pantry", perOz: 0.5, cup: 6 },
  { match: /almond|walnut|cashew|pecan|peanut|\bnuts\b/, aisle: "pantry", perOz: 0.5, cup: 5 },
  { match: /honey|maple syrup/, aisle: "pantry", perOz: 0.4, cup: 12 },
  { match: /olive oil|avocado oil/, aisle: "pantry", perOz: 0.45 },
  { match: /\boil\b|vinegar/, aisle: "pantry", perOz: 0.12 },
  { match: /hummus|guacamole/, aisle: "pantry", perOz: 0.4 },
  { match: /mayo|ranch|dressing|mustard|ketchup|salsa/, aisle: "pantry", perOz: 0.2 },
  { match: /\bsalt\b|sugar|flour|baking (soda|powder)/, aisle: "pantry", perOz: 0.06 },
  { match: /chocolate|nutella/, aisle: "pantry", perOz: 0.45, cup: 6 },
  // Produce
  { match: /berr/, aisle: "produce", perOz: 0.35, cup: 5 },
  { match: /spinach|kale|arugula/, aisle: "produce", perOz: 0.35, cup: 1 },
  { match: /salad|lettuce|romaine/, aisle: "produce", perOz: 0.28, cup: 1.5, each: 10 },
  { match: /slaw|cabbage/, aisle: "produce", perOz: 0.18, cup: 3 },
  { match: /cherry tomato|grape tomato/, aisle: "produce", perOz: 0.28, cup: 5.3 },
  { match: /tomato/, aisle: "produce", perOz: 0.13, cup: 6, each: 5 },
  { match: /bell pepper|jalape|\bpeppers?\b/, aisle: "produce", perOz: 0.2, cup: 5.3, each: 6 },
  { match: /carrot/, aisle: "produce", perOz: 0.1, cup: 4.5, each: 2.5 },
  { match: /celery/, aisle: "produce", perOz: 0.1, cup: 3.6, each: 1.5 },
  { match: /cucumber/, aisle: "produce", perOz: 0.09, cup: 4.5, each: 10 },
  { match: /zucchini|squash/, aisle: "produce", perOz: 0.12, cup: 4.4, each: 7 },
  { match: /avocado/, aisle: "produce", perOz: 0.22, cup: 5.3, each: 5.5 },
  { match: /banana/, aisle: "produce", perOz: 0.04, cup: 5.3, each: 6.5 },
  { match: /apple|pear|peach|orange/, aisle: "produce", perOz: 0.12, cup: 4, each: 7 },
  { match: /lemon|lime/, aisle: "produce", perOz: 0.17, each: 3 },
  { match: /onion|scallion|shallot/, aisle: "produce", perOz: 0.08, cup: 5.5, each: 8 },
  { match: /garlic|ginger/, aisle: "produce", perOz: 0.35, each: 2 },
  { match: /sweet potato/, aisle: "produce", perOz: 0.08, cup: 5, each: 8 },
  { match: /potato/, aisle: "produce", perOz: 0.12, cup: 5.3, each: 8 },
  { match: /pineapple|mango|melon|grapes/, aisle: "produce", perOz: 0.2, cup: 5.8 },
  { match: /tofu|tempeh/, aisle: "produce", perOz: 0.17, cup: 8.8 },
  { match: /broccoli|cauliflower|green bean|asparagus|brussels/, aisle: "produce", perOz: 0.16, cup: 3.5 },
  { match: /\bcorn\b|\bpeas\b/, aisle: "produce", perOz: 0.12, cup: 5.5, each: 6 },
  { match: /mushroom/, aisle: "produce", perOz: 0.3, cup: 2.5 },
  { match: /cilantro|parsley|basil|\bherbs?\b|\bdill\b|\bmint\b/, aisle: "produce", perOz: 0.9, cup: 1 },
];

const FALLBACK: Record<StoreAisle, number> = { produce: 0.18, meat_deli: 0.45, dairy_eggs: 0.25, pantry: 0.25, frozen: 0.18, other: 0.25 };

export const priceFor = (name: string): Price | undefined => {
  const n = name.toLowerCase();
  return PRICES.find((p) => p.match.test(n));
};

/** Where the store keeps it. What a recipe says only counts for things we don't know. */
export function storeAisle(name: string, stored: Aisle): StoreAisle {
  const known = priceFor(name);
  if (known) return known.aisle;
  return stored === "pantry_frozen" ? "other" : stored;
}

/** Ounces in one unit. */
const OUNCES: Record<string, number> = { oz: 1, lb: 16, g: 1 / 28.35, kg: 35.27, ml: 1 / 29.57, l: 33.8, can: 15, scoop: 1.1, bag: 12, bottle: 11, pouch: 5, clove: 0.15, slice: 1 };

export function ingredientCost(name: string, qty: number, unit: string, aisle: StoreAisle): number {
  const p = priceFor(name);
  const cup = p?.cup ?? 8;
  const ounces =
    unit === "cup" ? cup : unit === "tbsp" ? cup / 16 : unit === "tsp" ? cup / 48
    : unit === "slice" || unit === "pouch" || unit === "bag" || unit === "bottle" ? p?.each ?? OUNCES[unit]
    : OUNCES[unit] ?? p?.each ?? 3;
  return qty * ounces * (p?.perOz ?? FALLBACK[aisle]);
}

import type { Aisle, Ingredient, Meal } from "./types";

/**
 * How long food keeps in the fridge, in days. From the USDA's cold storage guidance (FoodKeeper), read through Clemson
 * Extension's chart (HGIC 3522) and UConn's produce guide, always taking the careful end where they differ. It decides
 * the order of a week and a few quiet hints. It never tells anybody that food is safe or unsafe to eat.
 */
export interface ShelfLife {
  /** Best used within this many days of buying it. */
  days: number;
  /** Raw or cooked meat and fish: worth freezing when its meal is further away. */
  meat: boolean;
}

/** Goes with every hint about how long food keeps. */
export const DATES_NOTE = "Dates are estimates. When in doubt, throw it out.";

const meat = (days: number): ShelfLife => ({ days, meat: true });
const food = (days: number): ShelfLife => ({ days, meat: false });

/** The first match wins, so prepared and shelf-stable foods come before the raw ones they are made from. */
const KEEPS: [RegExp, ShelfLife | null][] = [
  // Cupboard and freezer.
  [/\b(canned|can of|dry|dried|frozen|jerky|broth|stock|bouillon|soup mix|powder|seasoning|paste|sauce|peanut butter|jam)\b/, null],
  // Cooked and cured.
  [/\b(cooked|baked|roasted|rotisserie|leftover)\b.*\b(chicken|turkey|beef|pork|shrimp|salmon|fish|ham|sausage|brisket|steak)\b|\b(chicken|turkey|beef|pork|shrimp|salmon|fish|sausage|brisket|steak)\b.*\b(cooked|baked|roasted)\b|rotisserie/, meat(4)],
  [/\bbacon\b/, meat(7)],
  [/\b(deli|lunch ?meat|sliced ham|ham|prosciutto|salami|pepperoni)\b/, meat(4)],
  [/\bhot dogs?\b/, meat(7)],
  // Raw.
  [/\bground\b|\bminced (?:beef|meat|turkey|chicken|pork)\b|\bsausages?\b/, meat(2)],
  [/\b(shrimps?|prawns?|scallops?|crab|mussels|clams)\b/, meat(2)],
  [/\b(salmon|tilapia|cod|tuna|trout|halibut|haddock|mahi|snapper|fish|fillets?)\b/, meat(2)],
  [/\b(chicken|turkey|duck|poultry)\b/, meat(2)],
  [/\b(steaks?|roast|sirloin|brisket|chuck|flank|beef|lamb|pork|veal)\b/, meat(5)],
  // Vacuum packed soy keeps longer than this unopened, but not once it is opened.
  [/\b(tofu|tempeh|seitan|edamame)\b/, food(7)],
  // Eggs and dairy.
  [/\bhard[- ]boiled\b/, food(7)],
  [/\bliquid egg/, food(3)],
  [/\beggs?\b/, food(28)],
  [/\b(cottage cheese|ricotta|paneer|hummus|feta|fresh mozzarella)\b/, food(7)],
  [/\b(cream cheese)\b/, food(14)],
  [/\bsour cream\b/, food(21)],
  [/\bcheese\b|\b(cheddar|parmesan|mozzarella|provolone|swiss)\b/, food(28)],
  [/\bbutter\b/, food(30)],
  [/\byogurt\b/, food(7)],
  [/\b(half-and-half|cream)\b/, food(10)],
  [/\bmilk\b/, food(7)],
  // Produce.
  [/\b(raspberries|blackberries|strawberries|blueberries|berries)\b/, food(3)],
  [/\b(broccoli|asparagus|green beans|cauliflower|zucchini|squash|avocados?|mushrooms?|bananas?|green onions?|scallions?)\b/, food(5)],
  [/\b(spinach|kale|arugula|greens|lettuce|romaine|salad mix)\b/, food(5)],
  [/\b(cilantro|parsley|basil|herbs?|dill)\b/, food(7)],
  [/\b(peppers?|cucumbers?|celery|cabbage|tomato(?:es)?)\b/, food(7)],
  [/\b(carrots?|lemons?|limes?|oranges?|lemon juice|lime juice)\b/, food(14)],
  [/\b(apples?|potato(?:es)?|onions?|garlic|sweet potato(?:es)?|ginger)\b/, food(30)],
];

/** For a food we don't recognize: a careful guess from its part of the store, and nothing at all when that is unknown too. */
const BY_AISLE: Partial<Record<Aisle, ShelfLife>> = { meat_deli: meat(2), dairy_eggs: food(7), produce: food(3) };

/** Null when it keeps for weeks, or when we can't tell. Then nothing is tracked. */
export function shelfLife(name: string, aisle?: Aisle): ShelfLife | null {
  const text = name.toLowerCase();
  if (aisle === "pantry_frozen") return null;
  const known = KEEPS.find(([pattern]) => pattern.test(text));
  if (known) return known[1];
  return aisle ? (BY_AISLE[aisle] ?? null) : null;
}

/** In the freezer raw meat keeps for months. We plan it well within that. */
export const FROZEN_DAYS = 60;
/** Cooked leftovers: three to four days in the fridge. */
export const LEFTOVER_DAYS = 3;
/** Meat for a meal further away than this is better frozen. */
export const FREEZE_AFTER_DAYS = 2;

const NOTHING_FRESH = 30;
/** How soon a meal should be cooked after shopping: its most delicate ingredient decides. Fish and ground meat come first. */
export function cookWithin(meal: Pick<Meal, "ingredients">): number {
  const lives = meal.ingredients.map((i: Ingredient) => ({ life: shelfLife(i.name, i.aisle), name: i.name }));
  const meats = lives.filter(({ life }) => life?.meat).map(({ life, name }) => life!.days - (/salmon|tilapia|cod|fish|shrimp|tuna/i.test(name) && life!.days <= 2 ? 1 : 0));
  if (meats.length) return Math.min(...meats);
  // Vegetables don't rush a meal the way raw meat does.
  const rest = lives.map(({ life }) => life?.days ?? NOTHING_FRESH);
  return Math.max(6, Math.min(NOTHING_FRESH, ...rest));
}

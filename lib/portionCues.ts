import { avoids } from "./logic/avoidFoods";
import { normalizeFoodTerm } from "./logic/foodPrefs";
import type { DietPreference, Ingredient, Meal } from "./types";
import { formatQty } from "./units";

/**
 * Amounts and portions for a kitchen without a scale: part of a pack, a palm, a cup, a count, and how many equal
 * portions to split a dish into. Rules only, so the same food always reads the same, in the library and in a person's
 * own recipes.
 */

const OZ_PER: Record<string, number> = { oz: 1, ounce: 1, ounces: 1, lb: 16, lbs: 16, pound: 16, pounds: 16, g: 1 / 28.3495, gram: 1 / 28.3495, grams: 1 / 28.3495, kg: 35.274 };

const FRACTIONS: [number, string][] = [[0, ""], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""]];

/** The nearest amount a measuring cup has: 0.4 is "⅓", 1.7 is "1⅔". Never zero. */
function kitchenNumber(n: number): { value: number; text: string } {
  const whole = Math.floor(n + 1e-6);
  const [part, sign] = [...FRACTIONS].sort((a, b) => Math.abs(n - whole - a[0]) - Math.abs(n - whole - b[0]))[0];
  const value = whole + part;
  if (value < 0.25) return { value: 0.25, text: "¼" };
  return { value, text: part === 1 ? String(whole + 1) : `${whole || ""}${sign}` };
}
/** Pieces, in halves for a plate and whole for a batch. Close to one is one. */
const half = (n: number) => (n >= 0.7 && n <= 1.3 ? 1 : n > 3 ? Math.round(n) : Math.max(0.5, Math.round(n * 2) / 2));
const halfText = (n: number) => `${Math.floor(n) || ""}${n % 1 ? "½" : ""}`;
const many = (n: number, one: string, more = `${one}s`) => `${halfText(n)} ${n > 1 ? more : one}`;
const cups = (n: number) => {
  const { value, text } = kitchenNumber(n);
  return `${text} ${value > 1 ? "cups" : "cup"}`;
};
/** Small amounts keep their half, larger ones are whole. Never a decimal. */
const about = (oz: number) => `(about ${oz < 2 ? halfText(half(oz)) : Math.round(oz)} oz)`;

/** Parts of a 1 lb pack, by the ounces they hold. */
const PACK: [number, string][] = [[3.2, "⅕"], [4, "¼"], [16 / 3, "⅓"], [8, "½"], [32 / 3, "⅔"], [12, "¾"]];

function packOf(oz: number): string {
  if (oz >= 14.5) {
    const { value, text } = kitchenNumber(oz / 16);
    return value === 1 ? "1 whole 1 lb pack" : `${text} packs of 1 lb ${about(oz)}`;
  }
  const [size, part] = [...PACK].sort((a, b) => Math.abs(a[0] - oz) - Math.abs(b[0] - oz))[0];
  // Six ounces is neither a third nor a half, and saying so keeps the calories honest.
  const off = oz / size - 1;
  const lean = off > 0.08 ? "a little over " : off < -0.08 ? "a little under " : "";
  return `${lean}${part} of a 1 lb pack ${about(oz)}`;
}

const palms = (oz: number, noun: string, each: number) => `${many(half(oz / each), `palm-sized ${noun}`)} ${about(oz)}`;

/** Dry pasta by the cup. Short shapes, about 4 oz to a cup. */
const pastaCups = (oz: number) => `${cups(oz >= 1 && oz <= 1.5 ? 1 / 3 : oz / 4)} dry`;

const spoons = (tbsp: number) => (tbsp < 0.9 ? `about ${tbsp < 0.5 ? 1 : 2} tsp` : `about ${Math.round(tbsp)} tbsp`);

const FISH = /\b(salmon|cod|tilapia|halibut|trout|mahi|haddock|snapper|bass|swordfish|catfish|pollock|flounder|sole|fish)\b/;
const MEAT = /\b(steak|sirloin|flank|round|chuck|brisket|roast|beef|pork|tenderloin|loin|chops?|lamb|veal|venison|bison)\b/;

/** The first rule that knows a food decides. Each gets the food's name and its ounces. */
const CUES: [RegExp, (oz: number, name: string) => string][] = [
  [/\btortilla chips?\b|\b(potato|pita|corn) chips?\b|\bpretzels?\b|\bcrackers?\b/, (oz) => (oz <= 0.75 ? "a small handful" : `${Math.max(1, Math.round(oz))} ${oz < 1.5 ? "handful" : "handfuls"}`)],
  [/\bjerky\b/, (oz) => `${oz < 2.5 ? "a small handful" : `${Math.round(oz / 1.5)} small handfuls`} ${about(oz)}`],
  [/\bbacon\b/, (oz) => many(Math.max(1, Math.round(oz)), "slice")],
  [/\bbreakfast sausage\b|\bsausage (links?|patt)/, (oz) => `${Math.max(1, Math.round(oz / 0.85))} small ${oz / 0.85 < 1.5 ? "link or patty" : "links or patties"}`],
  [/\b(sausages?|bratwurst|chorizo|kielbasa|hot dogs?)\b/, (oz) => `${many(half(oz / 3), "link")} ${about(oz)}`],
  [/\bdeli\b|\blunch ?meat\b|\bprosciutto\b|\bpastrami\b|\bsalami\b|\bpepperoni\b/, (oz) => many(Math.max(1, Math.round(oz)), "slice")],
  [/\bground (beef|chicken|turkey|pork|lamb|bison|veal|meat|sirloin|chuck|round)\b|\b(beef|turkey|chicken|pork|lamb) mince\b|\bminced (beef|turkey|chicken|pork|lamb)\b/, packOf],
  [/\b(shrimps?|prawns?)\b/, (oz) => {
    const low = Math.max(1, Math.floor(oz * 2.4));
    return `about ${low}–${low + (oz > 2 ? 3 : 1)} large shrimp`;
  }],
  [/\b(cooked|shredded|rotisserie|roasted|leftover)\b.*\b(chicken|turkey)\b|\b(chicken|turkey)\b.*\b(cooked|shredded|diced)\b/, (oz) => `${cups(oz / 5)} diced or shredded`],
  [/\bthighs?\b/, (oz) => `${many(oz / 3.5 < 0.75 ? 0.5 : Math.round(oz / 3.5), "boneless thigh")} ${about(oz)}`],
  [/\bdrumsticks?\b/, (oz) => many(Math.max(1, Math.round(oz / 4)), "drumstick")],
  [/\b(chicken|turkey)\b(?!.*\b(broth|stock)\b)/, (oz) => palms(oz, "piece", 5)],
  [/\btuna\b(?!.*\bsteak)/, (oz) => `${many(half(oz / 5), "small can")} ${about(oz)}`],
  [FISH, (oz) => palms(oz, "fillet", 6)],
  [/\bsweet potato(es)?\b|\byams?\b/, (oz) => `${many(half(oz / 5.5), "small-medium sweet potato", "small-medium sweet potatoes")}${half(oz / 5.5) === 1 ? " (fist-sized)" : ""}`],
  [/\bpotato(es)?\b(?!.*\b(starch|flour|bread)\b)/, (oz) => `${many(half(oz / 5.5), "small-medium potato", "small-medium potatoes")}${half(oz / 5.5) === 1 ? " (fist-sized)" : ""}`],
  [/\b(pasta|spaghetti|penne|macaroni|rotini|fusilli|linguine|fettuccine|noodles?|orzo|rigatoni|ziti|farfalle)\b(?!.*\b(sauce|cooked)\b)/, pastaCups],
  [/\bcream cheese\b|\bbutter\b|\bmascarpone\b|\b(oil|mayo|mayonnaise)\b/, (oz) => spoons(oz * 2)],
  [/\b(cottage cheese|ricotta|yogh?urt|milk|cream|broth|stock|sauce|salsa|juice|water|hummus|puree)\b/, (oz) => (oz < 1.75 ? spoons(oz * 2) : cups(oz / 8))],
  [/\b(cheese|mozzarella|cheddar|parmesan|feta|provolone|gruyere|monterey|pepper jack|gouda|swiss)\b/, (oz, name) => {
    const shape = /\b(feta|goat|blue|cotija|queso fresco)\b|\bcrumbl/.test(name) ? "crumbled" : "shredded";
    return oz < 0.9 ? `${Math.max(1, Math.round(oz * 4))} tbsp ${shape}` : `${cups(oz / 4)} ${shape}`;
  }],
  [MEAT, (oz, name) => {
    // A roast is bought whole, and its weight is on the label.
    if (oz >= 16 && /\b(chuck|brisket|roast|shoulder|loin)\b/.test(name)) return `1 piece of about ${kitchenNumber(oz / 16).text} lb, by the label`;
    return palms(oz, "piece", 6);
  }],
  [/\b(tofu|tempeh)\b/, (oz, name) => { const { value, text } = kitchenNumber(oz / (/tempeh/.test(name) ? 8 : 14)); return `${text} ${value > 1 ? "blocks" : "block"}`; }],
  [/\b(spinach|arugula|kale|lettuce|greens|slaw|salad mix|herbs)\b/, (oz) => `${Math.max(1, Math.round(oz))} loose ${oz < 1.5 ? "handful" : "handfuls"}`],
  [/\b(rice|quinoa|lentils?|beans|chickpeas|edamame|couscous|barley|farro|sugar)\b/, (oz) => (oz < 0.9 ? spoons(oz * 2.3) : cups(oz / 7))],
  [/\b(oats|oatmeal|granola|cereal|flour|breadcrumbs|panko|protein powder|whey|cocoa)\b/, (oz) => (oz < 0.7 ? spoons(oz * 4) : cups(oz / 3.5))],
  [/\b(nuts?|almonds?|walnuts?|pecans?|cashews?|pistachios?|peanuts|seeds|raisins|chocolate|chips|dried)\b/, (oz) => (oz < 0.6 ? spoons(oz * 3) : `${many(half(oz), "small handful")} ${about(oz)}`)],
  [/\b(mushrooms?|broccoli|cauliflower|peppers?|onions?|carrots?|peas|corn|zucchini|squash|tomato(es)?|cabbage|cucumbers?|berries|strawberries|blueberries|mango|pineapple|vegetables?|veggies|green beans|asparagus|celery|eggplant|fruit)\b/, (oz) => (oz < 1 ? spoons(oz * 3) : `${cups(oz / 4.5)} chopped`)],
];

/** Anything the list doesn't know: spoons for a little, fists for more. A fist holds about a cup. */
function household(oz: number): string {
  if (oz < 0.1) return "a pinch";
  if (oz < 1) return spoons(oz * 2.5);
  return `${many(half(oz / 5), "fist-sized portion")} ${about(oz)}`;
}

/** Cups, spoons and counts, on the marks a measuring cup has. The unit is written the way formatQty writes it. */
function measured(qty: number, unit: string): string {
  const { value, text } = qty >= 10 ? { value: Math.round(qty), text: String(Math.round(qty)) } : qty < 0.2 ? { value: 0.125, text: "⅛" } : kitchenNumber(qty);
  return `${text}${formatQty(value > 1 ? 2 : 1, unit).replace(/^\d+/, "")}`;
}

/** An amount as somebody without a scale would measure it. `scaledQty` is in the ingredient's own unit. */
export function formatScaleFreeQty(ingredient: Pick<Ingredient, "name" | "unit">, scaledQty: number): string {
  const perUnit = OZ_PER[ingredient.unit.trim().toLowerCase()];
  if (!perUnit) {
    if (ingredient.unit === "to taste") return ingredient.unit;
    return measured(scaledQty, ingredient.unit);
  }
  const oz = scaledQty * perUnit;
  const name = ingredient.name.toLowerCase();
  // Dried spices are weighed in grams by nobody.
  if (oz < 0.15 && !CUES.slice(0, 6).some(([food]) => food.test(name))) return household(oz);
  const cue = CUES.find(([food]) => food.test(name));
  return cue ? cue[1](oz, name) : household(oz);
}

/** Hard limit for a portion, the same band the rest of the app uses. */
const OVER_KCAL = 75;
export const MIN_SPLITS = 2;
export const MAX_SPLITS = 12;

/** Whose plate a top-up is for. */
export interface Eater {
  dislikes: readonly string[];
  diet: DietPreference;
}

/** The plain foods a top-up can name, and what somebody may have written on their avoid list that rules each one out. */
const ADD_ONS = {
  rice: { food: "cooked rice", vegetarian: true, refused: /\b(rice|grain|carb|carbohydrate|starch)\b/ },
  tortilla: { food: "whole-wheat tortilla", vegetarian: true, refused: /\b(tortilla|gluten|wheat|whole[- ]wheat|celiac|coeliac|flour|bread|wrap|grain|carb|carbohydrate|starch)\b/ },
  fruit: { food: "fruit", vegetarian: true, refused: /\b(fruit|fructose)\b/ },
} satisfies Record<string, { food: string; vegetarian: boolean; refused: RegExp }>;
type AddOn = keyof typeof ADD_ONS;

function eats({ dislikes, diet }: Eater, id: AddOn): boolean {
  const { food, vegetarian, refused } = ADD_ONS[id];
  if (diet === "vegetarian" && !vegetarian) return false;
  return !dislikes.some((dislike) => {
    const term = normalizeFoodTerm(dislike);
    return !!term && (refused.test(term) || normalizeFoodTerm(food).includes(term) || avoids(dislike.trim().toLowerCase(), term, [food]));
  });
}

/**
 * Plain foods that fill a gap, in steps of about 100 kcal. Only what this person eats is named, and nothing at all when
 * that leaves no option or when nobody said whose plate it is.
 */
function addOnFor(gapKcal: number, eater: Eater | undefined): string | null {
  if (!eater) return null;
  const rice = Math.max(3, Math.round(gapKcal / 103)) / 2;
  const all: [text: string, ...needs: AddOn[]][] =
    gapKcal <= 150 ? [["½ cup cooked rice", "rice"], ["1 whole-wheat tortilla", "tortilla"], ["1 piece of fruit", "fruit"]]
    : gapKcal <= 260 ? [["1 cup cooked rice", "rice"], ["1 whole-wheat tortilla and 1 piece of fruit", "tortilla", "fruit"]]
    : [[`${halfText(rice)} cups cooked rice`, "rice"], [`${halfText(rice - 0.5)} ${rice - 0.5 > 1 ? "cups" : "cup"} and 1 piece of fruit`, "rice", "fruit"]];
  const options = all.filter(([, ...needs]) => needs.every((id) => eats(eater, id))).map(([text]) => text);
  if (!options.length) return null;
  const list = options.length === 3 ? `${options[0]}, ${options[1]}, or ${options[2]}`
    : options.length === 1 ? options[0]
    : options[1].includes(" and ") ? `${options[0]}, or ${options[1]},` : options.join(" or ");
  return `Add ${list} to get closer to today's target.`;
}

export interface SplitCount {
  splits: number;
  kcalPerPortion: number;
  /** What to eat beside it when an equal portion is too small. Null when it is enough, or nothing suits this person. */
  addOnHint: string | null;
}

/**
 * How many equal portions to split a dish into, so that one is as close to the meal's calories as whole numbers allow
 * and never more than 75 over. `mealKcal` is one of the `recipeServings`.
 */
export function bestSplitCount(recipeServings: number, plannedPortion: number, mealKcal: number, slotBudgetKcal: number, eater?: Eater): SplitCount {
  const total = recipeServings * mealKcal;
  const budget = Math.max(1, slotBudgetKcal);
  const off = (n: number) => Math.abs(total / n - budget);
  const wish = recipeServings / Math.max(0.01, plannedPortion);
  let splits = MIN_SPLITS;
  for (let n = MIN_SPLITS + 1; n <= MAX_SPLITS; n++) {
    if (total / splits > budget + OVER_KCAL || off(n) < off(splits) - 1e-6 || (Math.abs(off(n) - off(splits)) <= 1e-6 && Math.abs(n - wish) < Math.abs(splits - wish))) splits = n;
  }
  // A tray of 24 muffins needs more than twelve portions. The calories come first.
  while (total / splits > budget + OVER_KCAL) splits += 1;
  const kcalPerPortion = Math.round(total / splits);
  const gap = budget - total / splits;
  return { splits, kcalPerPortion, addOnHint: gap > OVER_KCAL ? addOnFor(gap, eater) : null };
}

export type PortionMode = "one" | "two" | "batch";
export type DishKind = "soup" | "sheet" | "countable" | "pan" | "bowl" | "plain";

/** What a dish looks like when it is done, from its name and then its steps. */
export function dishKind(meal: Pick<Meal, "name" | "steps">): DishKind {
  const name = meal.name.toLowerCase();
  const steps = meal.steps.join(" ").toLowerCase();
  if (/\b(soup|chili|stew|chowder|minestrone|tagine|bourguignon|gumbo)\b/.test(name) && !/\bchili mac\b/.test(name)) return "soup";
  if (/\bsheet[- ]pan\b/.test(name)) return "sheet";
  if (/\bbowls?\b/.test(name)) return "bowl";
  if (/\bstuffed .*(peppers?|zucchini)\b(?!.*casserole)/.test(name)) return "countable";
  if (/\b(casserole|lasagna|pie|quiche|frittata|enchiladas?|moussaka|brownies|cornbread|cobbler|egg bake)\b|\bbaked (mac|spaghetti|ziti|pasta|penne|oatmeal|oats)\b/.test(name)) return "pan";
  if (/\bhamburger helper\b/.test(name)) return "bowl";
  if (/\bhamburger steak\b/.test(name)) return "plain";
  if (/\b(tacos?|burgers?|hamburgers?|sliders?|wraps?|burritos?|quesadillas?|sandwich(es)?|sloppy joes|pancakes?|waffles?|muffins?|egg bites?|bites|bars|cookies|patties|roll-?ups?|toast|bagels?|pizzas?)\b/.test(name)) return "countable";
  if (/\bcurry\b|\bslow[- ]cooker\b|\bmasala\b|\bbutter chicken\b/.test(name)) return "soup";
  if (/\b(skillet|stir-?fry|pasta|spaghetti|noodles?|mac|macaroni|rice|scampi|stroganoff|hash|fajitas?|picadillo|primavera|risotto|salad|oats|oatmeal|parfait)\b/.test(name)) return "bowl";
  if (/\bsheet[- ]pan\b/.test(steps)) return "sheet";
  if (/\bslow[- ]cooker\b/.test(steps)) return "soup";
  if (/\bladle\b/.test(steps)) return "soup";
  return "plain";
}

/** How to cut a pan so the pieces come out equal. */
function grid(n: number): string {
  for (let rows = Math.floor(Math.sqrt(n)); rows > 1; rows--) if (n % rows === 0) return ` (e.g. ${rows}×${n / rows} for ${n})`;
  return "";
}

/** What the finished dish is called when it is split in two. */
function finished(kind: DishKind, name: string): string {
  if (kind === "soup") return "pot";
  if (kind === "pan" || kind === "sheet") return kind === "pan" ? "pan" : "sheet pan";
  if (/\b(skillet|hash|picadillo|fajitas?|scampi)\b/i.test(name)) return "skillet";
  if (/\bstir-?fry\b/i.test(name)) return "stir-fry";
  if (/\b(pasta|spaghetti|noodles?|mac|macaroni|primavera|stroganoff)\b/i.test(name)) return "pasta";
  return "dish";
}

/** The last step: how to portion the dish without a scale. `shares` is for two plates of a different size, tonight's first. */
export function portionStepText(meal: Pick<Meal, "name" | "steps">, mode: PortionMode, splits = 2, leftoverLabel = "tomorrow", shares?: [number, number]): string {
  if (mode === "one") return "Plate everything you made. This whole dish is your 1 meal.";
  const kind = dishKind(meal);
  if (mode === "two") {
    const what = finished(kind, meal.name);
    const [now, later] = shares ?? [1, 1];
    if (now !== later) {
      const part = kind === "pan" ? "pieces" : kind === "sheet" ? "sections" : kind === "soup" || kind === "bowl" ? "scoops" : "parts";
      return `Divide the finished ${what} into ${now + later} equal ${part}. Eat ${now} now and save ${later} in the fridge for ${leftoverLabel}.`;
    }
    const how = {
      soup: `Ladle the finished pot evenly into 2 bowls.`,
      sheet: `Divide the sheet pan into 2 equal sections.`,
      pan: `Cut the pan into 2 equal pieces.`,
      countable: `Divide everything evenly into 2 equal portions.`,
      bowl: `Split the finished ${what} evenly into 2 bowls.`,
      plain: `Split the finished dish evenly onto 2 plates.`,
    }[kind];
    return `${how} Eat 1 now and save 1 in the fridge for ${leftoverLabel}.`;
  }
  return {
    soup: `Ladle evenly into ${splits} bowls or containers. Your meal is 1 bowl.`,
    sheet: `Divide the sheet pan into ${splits} equal sections. Your meal is 1 section.`,
    pan: `Cut the pan into ${splits} equal pieces${grid(splits)}. Your meal is 1 piece.`,
    countable: `Divide evenly into ${splits} equal portions. Your meal is 1 portion.`,
    bowl: `Divide evenly into ${splits} bowls. Your meal is 1 bowl.`,
    plain: `Divide evenly into ${splits} equal portions. Your meal is 1 portion.`,
  }[kind];
}

/** What the import screen says about a recipe that makes more than one meal. `calories` and `proteinG` are for one of its servings. */
export function splitSummary(recipe: Pick<Meal, "calories" | "proteinG" | "slot"> & { servings: number }, slotBudgetKcal: number, eater?: Eater): { title: string; detail: string; short: string; addOnHint: string | null } {
  const slot = recipe.slot === "snack" ? "a snack" : recipe.slot;
  const total = recipe.servings * recipe.calories;
  if (total <= slotBudgetKcal + OVER_KCAL) {
    const gap = slotBudgetKcal - total;
    return {
      title: `This whole recipe is your ${recipe.slot}`,
      short: "the whole recipe is 1 meal",
      detail: `About ${Math.round(total)} kcal and ${Math.round(recipe.servings * recipe.proteinG)} g protein.`,
      addOnHint: gap > OVER_KCAL ? addOnFor(gap, eater) : null,
    };
  }
  const { splits, kcalPerPortion, addOnHint } = bestSplitCount(recipe.servings, slotBudgetKcal / Math.max(1, recipe.calories), recipe.calories, slotBudgetKcal, eater);
  return {
    title: `Split this recipe into ${splits} equal portions — eat 1 for ${slot}`,
    short: `eat 1 of ${splits} equal portions`,
    detail: `About ${kcalPerPortion} kcal and ${Math.round((recipe.servings * recipe.proteinG) / splits)} g protein per portion. Save the rest for later meals.`,
    addOnHint,
  };
}

/** One line for each hand measure. */
export const VISUAL_GUIDE: [string, string][] = [
  ["Palm", "~5 oz meat or fish"],
  ["Fist", "1 cup, or a medium potato"],
  ["Cupped hand", "½ cup rice or pasta"],
  ["Thumb", "1 tbsp oil, or 1 oz cheese"],
];

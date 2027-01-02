import { fromLibrary, MEALS } from "../data/library";
import type { Aisle, Ingredient } from "../types";
import { naturalUnit } from "../units";
import { foodKey } from "./groceryMerge";
import { canonicalRecipeUnit } from "./ingredientLine";

/**
 * How foods are sold. Meals ask for 5 oz of cooked chicken or 0.37 lb of ground beef; a store sells raw chicken by the
 * pound and eggs by the dozen. Everything is added up by weight first, then rounded up to what is on the shelf.
 */

const LB = 453.6;
const OZ = 28.35;

interface StoreFood {
  key: string;
  name: string;
  aisle: Aisle;
  /** Matched against the food's key, see foodKey(). */
  match: RegExp;
  /** The size it is sold in: grams, the amount shown for one, its unit, and the size printed on the package. */
  size: { g: number; qty: number; unit: string; label?: string; /** Sold by the ounce, and "1 tub" in a recipe is their own tub. */ ownPack?: true };
  /** What one piece weighs, for recipes that count instead of weigh. */
  each?: number;
  /** Raw or dry weight for one gram of it cooked. */
  raw?: number;
}

const by = {
  lb: (qty: number) => ({ g: qty * LB, qty, unit: "lb" }),
  /** A package with its weight on it, as US stores (Walmart, Kroger) stock it. */
  oz: (unit: string, oz: number, label = `${oz} oz`) => ({ g: oz * OZ, qty: 1, unit, label, ownPack: true as const }),
  /** For what weighs differently in the pan than on the label (drained beans), or comes in one size only. */
  pack: (unit: string, g: number, label?: string) => ({ g, qty: 1, unit, label }),
  one: (g: number) => ({ g, qty: 1, unit: "count" }),
};
const food = (aisle: Aisle) => (key: string, name: string, match: RegExp, size: StoreFood["size"], extra: Pick<StoreFood, "each" | "raw"> = {}): StoreFood => ({ key, name, aisle, match, size, ...extra });
const [meat, dairy, produce, pantry] = (["meat_deli", "dairy_eggs", "produce", "pantry_frozen"] as const).map(food);

const FOODS: StoreFood[] = [
  meat("ground beef", "Lean ground beef", /^(?:\d+ ?[\/ ]? ?\d+ )?ground beef$|^(?:beef )?mince$|^minced beef$/, by.lb(1)),
  meat("ground chicken", "Ground chicken", /^ground chicken$/, by.lb(1)),
  meat("chicken breast", "Chicken breasts, boneless", /^chicken breast$/, by.lb(0.5), { each: 200, raw: 1.33 }),
  meat("chicken thigh", "Chicken thighs, boneless", /^chicken thigh$/, by.lb(0.5), { each: 115, raw: 1.33 }),
  meat("flank steak", "Flank steak", /^flank steak$/, by.lb(0.5)),
  meat("sirloin steak", "Sirloin steak", /^sirloin steak$|^sirloin$/, by.lb(0.5), { each: 225 }),
  meat("top round steak", "Top round steak", /^top round steak$/, by.lb(0.5)),
  meat("chuck roast", "Beef chuck roast", /^(?:beef )?chuck roast$/, by.lb(0.5)),
  meat("corned beef", "Corned beef brisket", /^corned beef(?: brisket)?$/, by.lb(1), { raw: 1.4 }),
  meat("shrimp", "Raw peeled shrimp", /^(?:large |jumbo )?(?:shrimp|prawn)$/, by.lb(0.5), { each: 12, raw: 1.2 }),
  meat("salmon", "Salmon fillets", /^(?:atlantic )?salmon(?: fillet)?(?: baked)?$/, by.lb(0.5), { each: 170, raw: 1.2 }),
  meat("tilapia", "Tilapia fillets", /^tilapia(?: fillet)?$/, by.lb(0.5), { each: 115 }),
  meat("cod", "Cod fillets", /^cod(?: fillet)?$/, by.lb(0.5), { each: 140 }),
  meat("bacon", "Bacon", /^bacon(?: slice| strip)?$/, by.oz("pack", 12), { each: 28, raw: 2.5 }),
  meat("canadian bacon", "Canadian bacon", /^canadian bacon$/, by.oz("pack", 6), { each: 28 }),
  meat("deli ham", "Deli ham", /^(?:deli )?ham$/, by.oz("pack", 8), { each: 28 }),
  meat("deli chicken", "Deli rotisserie chicken slices", /^deli rotisserie chicken/, by.oz("pack", 8), { each: 28 }),
  meat("deli roast beef", "Deli roast beef", /^(?:deli )?roast beef(?: slice)?$/, by.oz("pack", 8), { each: 28 }),
  meat("pork sausage", "Pork breakfast sausage", /^pork breakfast sausage$/, by.oz("pack", 12), { each: 28, raw: 1.35 }),
  meat("turkey sausage", "Turkey breakfast sausage", /^turkey breakfast sausage$/, by.oz("pack", 12), { each: 28, raw: 1.35 }),

  dairy("egg", "Large eggs", /^(?:hard-boiled |boiled )?egg$/, by.pack("dozen", 600), { each: 50 }),
  dairy("egg white", "Liquid egg whites", /^(?:liquid )?egg white$/, by.oz("carton", 16), { each: 33 }),
  dairy("milk", "2% milk", /^(?:2% )?milk$/, by.pack("half gallon", 1950)),
  dairy("half-and-half", "Half-and-half", /^half-and-half$/, by.pack("pint", 480)),
  dairy("greek yogurt", "Plain nonfat Greek yogurt", /^(?:nonfat |fat-free )?greek yogurt$/, by.oz("tub", 32)),
  dairy("cottage cheese", "Low-fat cottage cheese", /^(?:low-fat )?cottage cheese$/, by.oz("tub", 16)),
  dairy("ricotta", "Part-skim ricotta", /^(?:part-skim )?ricotta(?: cheese)?$/, by.oz("tub", 15)),
  dairy("sour cream", "Light sour cream", /^(?:light )?sour cream$/, by.oz("tub", 8)),
  dairy("cream cheese", "Low-fat cream cheese", /^(?:low-fat |light )?cream cheese$/, by.oz("block", 8)),
  dairy("cheddar", "Shredded cheddar cheese", /^(?:sharp |mild )?cheddar$/, by.oz("bag", 8), { each: 28 }),
  dairy("mexican cheese", "Shredded Mexican blend cheese", /^mexican blend cheese$|^mexican cheese$/, by.oz("bag", 8)),
  dairy("mozzarella", "Part-skim mozzarella", /^(?:part-skim )?mozzarella(?: cheese)?$/, by.oz("bag", 8), { each: 28 }),
  dairy("parmesan", "Grated Parmesan cheese", /^parmesan$/, by.oz("container", 8)),
  dairy("vegetarian hard cheese", "Grated vegetarian hard cheese", /^vegetarian hard cheese$/, by.oz("container", 8)),
  dairy("feta", "Crumbled feta cheese", /^(?:crumbled )?feta(?: cheese)?$/, by.oz("tub", 6)),
  dairy("american cheese", "American cheese slices", /^american cheese(?: slice)?$/, by.oz("pack", 12), { each: 21 }),
  dairy("provolone", "Provolone cheese slices", /^provolone(?: cheese)?$/, by.oz("pack", 8), { each: 28 }),
  dairy("swiss", "Swiss cheese slices", /^swiss?(?: cheese)?$/, by.oz("pack", 8), { each: 28 }),
  dairy("butter", "Butter", /^butter$/, by.oz("box", 8)),
  dairy("hummus", "Hummus", /^hummus?$/, by.oz("tub", 10)),

  produce("garlic", "Garlic", /^garlic$/, by.pack("head", 36)),
  produce("onion", "Onions", /^onion$/, by.one(110)),
  produce("carrot", "Carrots", /^(?:baby )?carrot$/, by.oz("bag", 16, "1 lb"), { each: 61 }),
  produce("cilantro", "Cilantro", /^cilantro$/, by.pack("bunch", 60)),
  produce("broccoli", "Broccoli florets", /^broccoli(?: floret)?$/, by.oz("bag", 12)),
  produce("potato", "Potatoes", /^(?:russet |yukon gold |gold )?potato$/, by.lb(1), { each: 213 }),
  produce("green pepper", "Green bell peppers", /^green bell pepper$/, by.one(119)),
  produce("red pepper", "Red bell peppers", /^red bell pepper$/, by.one(119)),
  produce("romaine", "Romaine lettuce", /^romaine(?: lettuce)?$/, by.pack("head", 330)),
  produce("tomato", "Tomatoes", /^tomato$/, by.one(123)),
  produce("cherry tomato", "Cherry tomatoes", /^(?:cherry|grape) tomato$/, by.pack("pint", 298)),
  produce("mushroom", "Sliced mushrooms", /^(?:white |button |cremini )?mushroom$/, by.oz("pack", 8)),
  produce("cabbage", "Shredded cabbage", /^(?:green )?cabbage$/, by.oz("bag", 10)),
  produce("celery", "Celery", /^celery$/, by.pack("bunch", 450), { each: 40 }),
  produce("zucchini", "Zucchini", /^zucchini$/, by.one(196)),
  produce("avocado", "Avocados", /^avocado$/, by.one(150)),
  produce("spinach", "Baby spinach", /^(?:baby )?spinach$/, by.oz("container", 5)),
  produce("cucumber", "Cucumbers", /^(?:english )?cucumber$/, by.one(301)),
  produce("banana", "Bananas", /^banana$/, by.one(118)),
  produce("apple", "Apples", /^apple$/, by.one(182)),
  produce("blueberry", "Blueberries", /^blueberry$/, by.pack("pint", 340)),
  produce("strawberry", "Strawberries", /^strawberry$/, by.oz("container", 16, "1 lb"), { each: 12 }),

  produce("tofu", "Extra-firm tofu", /^(?:(?:super )?firm )?tofu(?: (?:drained|pressed|and))*$/, by.pack("block", 397, "14 oz")),
  produce("tempeh", "Tempeh", /^tempeh$/, by.pack("block", 227, "8 oz")),
  produce("ginger", "Fresh ginger", /^ginger(?: root)?$/, by.pack("piece", 60), { each: 15 }),

  pantry("lemon juice", "Lemon juice", /^lemon juice$/, by.pack("bottle", 240)),
  pantry("lime juice", "Lime juice", /^lime juice$/, by.pack("bottle", 240)),
  pantry("white rice", "White rice, uncooked", /^(?:long-grain )?white rice$|^rice$/, by.oz("bag", 32, "2 lb"), { raw: 0.36 }),
  pantry("quinoa", "Quinoa, uncooked", /^quinoa$/, by.oz("bag", 16, "1 lb"), { raw: 0.36 }),
  pantry("couscous", "Couscous, uncooked", /^couscous?$/, by.oz("box", 10), { raw: 0.42 }),
  pantry("barley", "Pearl barley, uncooked", /^(?:pearl )?barley$/, by.oz("bag", 16, "1 lb"), { raw: 0.33 }),
  pantry("lentil", "Dry lentils", /^(?:dry )?lentil$/, by.oz("bag", 16, "1 lb"), { raw: 0.42 }),
  pantry("pasta", "Dry pasta", /^(?:dry )?pasta$/, by.oz("box", 16, "1 lb"), { raw: 0.45 }),
  pantry("high-protein pasta", "Dry high-protein pasta", /^(?:dry )?high-protein pasta$/, by.pack("box", 411, "14.5 oz")),
  pantry("egg noodle", "Dry egg noodles", /^egg noodle$/, by.oz("bag", 12), { raw: 0.42 }),
  pantry("oat", "Old-fashioned rolled oats", /^(?:old-fashioned )?(?:rolled )?oats?$/, by.oz("canister", 18)),
  pantry("granola", "Granola", /^granola$/, by.pack("bag", 340, "12 oz")),
  pantry("flour", "All-purpose flour", /^flour$/, by.oz("bag", 32, "2 lb")),
  pantry("breadcrumb", "Plain dry breadcrumbs", /^(?:dry )?breadcrumb$/, by.pack("canister", 425, "15 oz")),
  pantry("whole-wheat bread", "Whole-wheat bread", /^whole[- ]wheat bread$/, by.pack("loaf", 640), { each: 32 }),
  pantry("hamburger bun", "Hamburger buns", /^(?:hamburger|burger) bun$/, by.pack("pack of 8", 352), { each: 44 }),
  pantry("corn tortilla", "Corn tortillas", /^corn tortilla$/, by.pack("pack of 30", 720), { each: 24 }),
  pantry("flour tortilla", "Flour tortillas", /^flour tortilla$/, by.pack("pack of 10", 490), { each: 49 }),
  pantry("english muffin", "English muffins", /^english muffin$/, by.pack("pack of 6", 342), { each: 57 }),
  pantry("bagel", "Plain bagels", /^bagel$/, by.pack("pack of 6", 630), { each: 105 }),
  pantry("pita", "Pita bread", /^pita(?: bread)?$/, by.pack("pack of 6", 360), { each: 60 }),
  pantry("tortilla chip", "Baked tortilla chips", /^(?:baked )?tortilla chip$/, by.pack("bag", 283, "10 oz")),
  pantry("beef broth", "Beef broth", /^beef broth$/, by.pack("carton", 946, "32 oz")),
  pantry("chicken broth", "Chicken broth", /^chicken broth$/, by.pack("carton", 946, "32 oz")),
  pantry("vegetable broth", "Vegetable broth", /^vegetable broth$/, by.pack("carton", 946, "32 oz")),
  pantry("tomato sauce", "Canned tomato sauce", /^(?:canned )?tomato sauce$/, by.pack("can", 425, "15 oz")),
  pantry("tomato paste", "Tomato paste", /^tomato paste$/, by.pack("can", 170, "6 oz")),
  pantry("diced tomato", "Canned diced tomatoes", /^canned diced tomato$/, by.pack("can", 411, "14.5 oz")),
  pantry("tomato and chile", "Canned diced tomatoes with green chiles", /^canned diced tomato with green chile$/, by.pack("can", 283, "10 oz")),
  pantry("crushed tomato", "Canned crushed tomatoes", /^(?:canned )?crushed tomato$/, by.pack("can", 411, "14.5 oz")),
  pantry("green chile", "Canned diced green chiles", /^canned diced green chile$/, by.pack("can", 113, "4 oz")),
  pantry("kidney bean", "Canned kidney beans", /^canned kidney bean(?: drained)?$/, by.pack("can", 266, "15 oz")),
  pantry("black bean", "Canned black beans", /^canned black bean(?: drained)?(?: and rinsed)?$/, by.pack("can", 240, "15 oz")),
  pantry("white bean", "Canned white beans", /^canned white bean(?: drained)?$/, by.pack("can", 262, "15 oz")),
  pantry("chickpea", "Canned chickpeas", /^canned chickpea(?: drained)?$/, by.pack("can", 253, "15 oz")),
  pantry("refried bean", "Canned vegetarian refried beans", /^canned (?:vegetarian )?refried bean$/, by.pack("can", 454, "16 oz")),
  pantry("coconut milk", "Canned coconut milk", /^canned coconut milk$/, by.pack("can", 400, "13.5 oz")),
  pantry("tuna", "Canned light tuna in water", /^canned light tuna/, by.pack("can", 142, "5 oz")),
  pantry("frozen corn", "Frozen corn", /^frozen corn$/, by.pack("bag", 340, "12 oz")),
  pantry("frozen pea", "Frozen peas", /^frozen pea$/, by.pack("bag", 340, "12 oz")),
  pantry("frozen green bean", "Frozen green beans", /^frozen green bean$/, by.pack("bag", 340, "12 oz")),
  pantry("frozen broccoli", "Frozen broccoli", /^frozen broccoli$/, by.pack("bag", 340, "12 oz")),
  pantry("edamame", "Frozen shelled edamame", /^(?:frozen )?(?:shelled )?edamame$/, by.pack("bag", 340, "12 oz")),
  pantry("hash brown", "Frozen shredded hash browns", /^frozen hash brown$/, by.pack("bag", 850, "30 oz")),
  pantry("salsa", "Salsa", /^salsa$/, by.pack("jar", 454, "16 oz")),
  pantry("marinara", "Marinara sauce", /^marinara(?: sauce)?$/, by.pack("jar", 680, "24 oz")),
  pantry("enchilada sauce", "Red enchilada sauce", /^(?:red )?enchilada sauce$/, by.pack("can", 283, "10 oz")),
  pantry("peanut butter", "Peanut butter", /^peanut butter$/, by.pack("jar", 454, "16 oz")),
  pantry("mayonnaise", "Light mayonnaise", /^(?:light )?mayonnaise$/, by.pack("jar", 440)),
  pantry("pickle", "Dill pickle slices", /^dill pickle(?: slice)?$/, by.pack("jar", 450)),
  pantry("soy sauce", "Soy sauce", /^soy sauce$/, by.pack("bottle", 300)),
  pantry("sriracha", "Sriracha", /^sriracha$/, by.pack("bottle", 480)),
  pantry("ketchup", "Ketchup", /^ketchup$/, by.pack("bottle", 570)),
  pantry("mustard", "Yellow mustard", /^(?:yellow )?mustard$/, by.pack("bottle", 226)),
  pantry("worcestershire sauce", "Worcestershire sauce", /^worcestershire sauce$/, by.pack("bottle", 290)),
  pantry("buffalo sauce", "Buffalo sauce", /^buffalo sauce$/, by.pack("bottle", 340)),
  pantry("ranch", "Ranch dressing", /^ranch(?: dressing)?$/, by.pack("bottle", 473)),
  pantry("teriyaki sauce", "Teriyaki sauce", /^teriyaki sauce$/, by.pack("bottle", 300)),
  pantry("barbecue sauce", "Barbecue sauce", /^(?:barbecue|bbq) sauce$/, by.pack("bottle", 510)),
  pantry("honey", "Honey", /^honey$/, by.pack("bottle", 340)),
  pantry("maple syrup", "Maple syrup", /^maple syrup$/, by.pack("bottle", 330)),
  pantry("brown sugar", "Brown sugar", /^brown sugar$/, by.oz("bag", 16, "1 lb")),
  pantry("chia seed", "Chia seeds", /^chia seed$/, by.pack("bag", 340, "12 oz")),
  pantry("soy protein", "Unflavored soy protein powder", /^(?:(?:vanilla|chocolate|unflavou?red|plain) )?soy protein(?: isolate)?(?: powder)?$/, by.pack("tub", 454, "1 lb")),
  pantry("whey", "Vanilla whey protein powder", /^(?:(?:vanilla|chocolate|unflavou?red|plain) )?(?:(?:whey )?(?:protein|isolate) powder|whey(?: protein(?: isolate)?| isolate)?(?: powder)?)$/, by.pack("tub", 900, "2 lb")),
  pantry("jerky", "Beef jerky", /^beef jerky$/, by.pack("bag", 85, "3 oz")),
  pantry("olive oil", "Olive oil", /^olive oil$/, by.pack("bottle", 460)),
  pantry("sesame oil", "Sesame oil", /^(?:toasted )?sesame oil$/, by.pack("bottle", 136)),
  pantry("canola oil", "Canola oil", /^canola oil$/, by.pack("bottle", 870)),
  pantry("taco seasoning", "Taco seasoning mix", /^taco seasoning(?: mix)?$/, by.pack("packet", 28)),
  pantry("chili seasoning", "Chili seasoning mix", /^chili seasoning(?: mix)?$/, by.pack("packet", 35)),
];
const BY_KEY = new Map(FOODS.map((f) => [f.key, f]));

const COOKED = /\b(?:cooked|baked|rotisserie|leftover|hard-boiled)\b/i;
const RAW_ALREADY = /\b(?:uncooked|raw)\b/i;

const matches = new Map<string, StoreFood | undefined>();
export function storeFood(name: string): StoreFood | undefined {
  if (!matches.has(name)) {
    if (matches.size > 2000) matches.clear();
    const key = foodKey(name);
    matches.set(name, FOODS.find((f) => f.match.test(key)));
  }
  return matches.get(name);
}

const SPOONS: Record<string, number> = { tsp: 1, tbsp: 3, "fl oz": 6, cup: 48, pint: 96, quart: 192, ml: 0.2029, liter: 202.9 };
const WEIGHT: Record<string, number> = { oz: OZ, lb: LB, g: 1, kg: 1000 };
const ML_PER_TSP = 4.93;
/** A cup of most foods. */
const CUP_G = 240;

/** What one unit of each food weighs, learned from the library's own recipes. */
const weights = fromLibrary(() => {
  const out = new Map<string, Record<string, number>>();
  for (const meal of MEALS) for (const i of meal.ingredients) {
    const known = storeFood(i.name);
    if (!known || !i.grams || !i.qty) continue;
    const units = out.get(known.key) ?? {};
    units[i.unit] ??= i.grams / i.qty;
    out.set(known.key, units);
  }
  return out;
});

function gramsOf(known: StoreFood, qty: number, unit: string): number | null {
  if (unit in WEIGHT) return qty * WEIGHT[unit];
  const units = weights().get(known.key) ?? {};
  if (units[unit]) return qty * units[unit];
  if (unit in SPOONS) {
    const measured = Object.keys(units).find((u) => u in SPOONS);
    // Without a measured cup, a spoonful of food weighs about what water does.
    return measured ? (qty * SPOONS[unit] * units[measured]) / SPOONS[measured] : qty * SPOONS[unit] * ML_PER_TSP;
  }
  if (["count", "piece", "slice", "stalk", "whole"].includes(unit)) {
    if (known.each) return qty * known.each;
    if (known.size.unit === "count") return qty * known.size.g;
    // "2 Greek yogurt" says no unit: about a cup each, or one package of something smaller.
    return qty * (units.count ?? (unit === "slice" ? OZ : Math.min(known.size.g, CUP_G)));
  }
  if (unit === "stick" && known.key === "butter") return qty * 113;
  if (unit === "clove") return qty * 3;
  // "1 can", "2 packages": that many of what the store sells.
  // Their own tubs and boxes stay rows of their own, as they were, so nothing ticked or at home loses its row.
  if ((unit === known.size.unit && !known.size.ownPack) || ["can", "jar", "bag", "bottle", "package", "bunch", "head", "loaf"].includes(unit)) return qty * known.size.g;
  return null;
}

export interface FoodAmount {
  /** The same food always has the same key, also in the kitchen. */
  key: string;
  name: string;
  aisle: Aisle;
  qty: number;
  /** "g" when we can weigh it, "ml" for other liquids, else what it is counted in. */
  unit: string;
}

/** Any amount of any food, as it would be bought: cooked chicken becomes raw, cooked rice becomes dry. */
export function foodAmount(i: Pick<Ingredient, "name" | "qty" | "unit" | "aisle" | "grams">): FoodAmount {
  const unit = canonicalRecipeUnit(i.unit);
  // "2 cans black beans" and "canned black beans" are the same shelf.
  const canned = unit === "can" && !/\bcanned\b/i.test(i.name) ? storeFood(`canned ${/^tomato(?:es)?$/i.test(i.name.trim()) ? "diced tomatoes" : i.name}`) : undefined;
  const known = canned ?? storeFood(i.name);
  const grams = known ? (i.grams ?? gramsOf(known, i.qty, unit)) : null;
  if (known && grams !== null) {
    const raw = known.raw && COOKED.test(i.name) && !RAW_ALREADY.test(i.name) ? known.raw : 1;
    return { key: known.key, name: known.name, aisle: known.aisle, qty: grams * raw, unit: "g" };
  }
  const natural = unit === "count" || (unit === "slice" && /bread$/i.test(i.name.trim())) ? naturalUnit(i.name) : null;
  if (natural) {
    const key = foodKey(i.name).slice(0, 60);
    if (natural.unit === "cup") return { key: `${key}|ml`, name: i.name.trim(), aisle: i.aisle, qty: (i.qty / natural.per) * SPOONS.cup * ML_PER_TSP, unit: "ml" };
    return { key: `${key}|${natural.unit}`, name: i.name.trim(), aisle: i.aisle, qty: i.qty / natural.per, unit: natural.unit };
  }
  const base = unit in WEIGHT ? "g" : unit in SPOONS ? "ml" : unit;
  const qty = unit in WEIGHT ? i.qty * WEIGHT[unit] : unit in SPOONS ? i.qty * SPOONS[unit] * ML_PER_TSP : i.qty;
  const key = foodKey(i.name).slice(0, 60);
  return { key: base === "g" ? key : `${key}|${base}`.slice(0, 80), name: i.name.trim(), aisle: i.aisle, qty, unit: base };
}

/** This much too little still makes the meal, so nobody buys a second pound for an ounce. */
export const CLOSE_ENOUGH = 0.06;
const up = (total: number, size: number) => Math.max(1, Math.ceil(total / size - CLOSE_ENOUGH));
const stepUp = (total: number, size: number) => Math.max(size, Math.ceil(total / size - 1e-6) * size);

/** Other seasonings and oils are bought whole too, however little a week needs. Dry spices have their own jar, see isJar. */
function packOf(key: string, called = ""): { unit: "bottle" | "jar" | "can"; ml: number } | null {
  if (/\bfresh\b(?!ly)/i.test(called)) return null;
  const name = key.replace(/\|(?:ml|tsp|tbsp|cup|count)$/, "");
  if (/\bspray$/.test(name)) return { unit: "can", ml: 150 };
  if (/\b(?:oil|extract)$/.test(name)) return { unit: "bottle", ml: /extract$/.test(name) ? 59 : 473 };
  if (/\bbaking (?:powder|soda)$/.test(name)) return { unit: "can", ml: 240 };
  return isStapleName(name) || /^(?:dried|ground) (?:thyme|basil|parsley|rosemary|dill|sage|mint|marjoram|ginger|coriander|nutmeg|clove|cardamom|allspice|mustard)$/.test(name) ? { unit: "jar", ml: 60 } : null;
}

export interface StoreAmount {
  /** As the list shows it. A package carries its size: "tub (32 oz)". */
  qty: number;
  unit: string;
  /** The same amount in the food's own unit, for the kitchen. */
  base: number;
}

/** Dry spices are measured by the spoon and bought by the jar. The key ends in the unit they are added up in. */
const SPICE_JAR = /\b(?:cinnamon|turmeric|curry powder|paprika|cumin(?: seed)?|oregano|chili powder|garlic powder|onion powder|red pepper flakes?|nutmeg|cayenne(?: pepper)?|allspice|italian seasoning)\|ml$/;
/** Sold fresh as well: a jar only when the recipe says dried or ground. */
const DRIED = /\b(?:thyme|basil|rosemary|sage|parsley|dill|marjoram|ginger|coriander|cloves?|cardamom)\|ml$/;
const isJar = (key: string, name = "") => !/\bfresh\b(?!ly)/i.test(name) && (SPICE_JAR.test(key) || (DRIED.test(key) && /\b(?:dried|dry|ground)\b/i.test(name)));
const JAR_ML = 100;

/** Rounded up to what a store sells. `metric` keeps a person's own grams and millilitres. */
export function storeAmount(food: Pick<FoodAmount, "key" | "qty" | "unit"> & { name?: string }, metric = false): StoreAmount {
  const known = food.unit === "g" ? BY_KEY.get(food.key) : undefined;
  if (known) {
    const n = up(food.qty, known.size.g);
    const { g, qty, unit, label } = known.size;
    return { qty: n * qty, unit: label ? `${unit} (${label})` : unit, base: n * g };
  }
  if (food.unit === "g") {
    if (metric) {
      const g = food.qty >= 1000 ? stepUp(food.qty, 250) : stepUp(food.qty, 25);
      return g >= 1000 ? { qty: g / 1000, unit: "kg", base: g } : { qty: g, unit: "g", base: g };
    }
    const pounds = food.qty >= 12 * OZ;
    const qty = pounds ? Math.max(1, stepUp(food.qty / LB - 0.01, 0.5)) : stepUp(food.qty / OZ - 0.01, 1);
    return { qty, unit: pounds ? "lb" : "oz", base: qty * (pounds ? LB : OZ) };
  }
  if (food.unit === "ml") {
    if (isJar(food.key, food.name)) {
      const n = up(food.qty, JAR_ML);
      return { qty: n, unit: "jar", base: n * JAR_ML };
    }
    const pack = packOf(food.key, food.name);
    if (pack) {
      const n = up(food.qty, pack.ml);
      return { qty: n, unit: pack.unit, base: n * pack.ml };
    }
    if (metric) {
      const ml = food.qty >= 1000 ? stepUp(food.qty, 250) : stepUp(food.qty, 25);
      return ml >= 1000 ? { qty: ml / 1000, unit: "liter", base: ml } : { qty: ml, unit: "ml", base: ml };
    }
    const tsp = food.qty / ML_PER_TSP;
    const [unit, size] = tsp < 3 - 1e-6 ? (["tsp", 0.25] as const) : tsp < 12 - 1e-6 ? (["tbsp", 0.5] as const) : (["cup", 0.25] as const);
    const qty = stepUp(tsp / SPOONS[unit], size);
    return { qty, unit, base: qty * SPOONS[unit] * ML_PER_TSP };
  }
  const qty = stepUp(food.qty, 1);
  return { qty, unit: food.unit, base: qty };
}

const STAPLE_NAME = /\b(salt|pepper|garlic powder|onion powder|cinnamon|turmeric|curry powder|paprika|cumin|oregano|chili powder|red pepper flakes|bay lea(?:f|ves)|vanilla extract|baking (?:powder|soda)|seasoning|spice|spices|oil|cooking spray)\b/i;
const FRESH_PEPPER = /\b(bell|sweet|red|green|yellow|orange|chili|chile|banana|poblano|serrano|habanero|jalape[nñ]o) peppers?\b(?! flakes)|\bpeppers\b/i;
/** Always assumed to be at home. */
export const isStapleName = (name: string) => STAPLE_NAME.test(name) && !FRESH_PEPPER.test(name);

export const STORE_FOODS: readonly StoreFood[] = FOODS;

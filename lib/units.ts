import type { UnitSystem } from "./types";

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const inToCm = (inches: number) => inches * CM_PER_IN;
export const cmToIn = (cm: number) => cm / CM_PER_IN;

export const weightUnit = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");
export const toDisplayWeight = (kg: number, u: UnitSystem) => (u === "imperial" ? kgToLb(kg) : kg);
export const fromDisplayWeight = (v: number, u: UnitSystem) => (u === "imperial" ? lbToKg(v) : v);

export function formatWeight(kg: number, u: UnitSystem): string {
  return `${toDisplayWeight(kg, u).toFixed(1)} ${weightUnit(u)}`;
}

/** Signed change, e.g. "−1.1 lb". */
export function formatWeightChange(kg: number, u: UnitSystem): string {
  const v = Number(toDisplayWeight(kg, u).toFixed(1));
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  return `${sign}${Math.abs(v).toFixed(1)} ${weightUnit(u)}`;
}

const FRACTIONS: [number, string][] = [
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [0.75, "¾"],
];

/** Written the same for one and for many. */
const INVARIANT = new Set(["oz", "tbsp", "tsp", "fl oz", "g", "kg", "ml", "lb", "dozen"]);

/** 1.5 cup → "1½ cups"; counts have no unit word. A package keeps the size on its label: "2 tubs (32 oz each)". */
export function formatQty(qty: number, unit: string): string {
  if (unit === "to taste") return unit;
  const pack = /^(.+) \(([^)]+)\)$/.exec(unit);
  if (pack) return `${formatQty(qty, pack[1])} (${pack[2]}${qty > 1 ? " each" : ""})`;
  const whole = Math.floor(qty + 1e-6);
  const frac = FRACTIONS.find(([f]) => Math.abs(qty - whole - f) < 0.02);
  const n = frac ? `${whole || ""}${frac[1]}` : String(Number(qty.toFixed(2)));
  if (unit === "count") return n;
  if (INVARIANT.has(unit) || qty <= 1) return `${n} ${unit}`;
  if (unit.startsWith("pack of ")) return `${n} ${unit.replace("pack", "packs")}`;
  if (unit === "loaf") return `${n} loaves`;
  return `${n} ${unit}${/(?:ch|sh|x)$/.test(unit) ? "es" : "s"}`;
}

/**
 * What a shop calls one of a food that nobody counts: "2 bread" is a loaf, "1 cheese" is a block. `per` is how many of
 * the recipe's own count one of them covers.
 */
const NATURAL: [RegExp, string, number][] = [
  [/\b(?:flat|crisp|pita |naan )bread$|\bnaans?$/, "pack", 6],
  [/\bbreads?$|\bsourdough$|\bbaguettes?$/, "loaf", 20],
  [/\b(?:shredded|grated|crumbled)\b.*\bcheeses?$/, "bag", 8],
  [/\bcheeses?$/, "block", 8],
  [/\byogh?urts?(?: cups?)?$/, "cup", 1],
  [/\b(?:tofu|tempeh)$/, "block", 1],
  [/\b(?:milk|juice|broth|stock|kefir|cream)$/, "carton", 4],
  [/\b(?:lettuce|cabbage|cauliflower|broccoli)$/, "head", 1],
  [/\b(?:celery|parsley|cilantro|basil|mint|dill|thyme|rosemary|asparagus)$/, "bunch", 1],
  [/\b(?:spinach|arugula|kale|greens|rice|oats|oatmeal|flour|sugar|quinoa|couscous|lentils?|granola|cereal|noodles?)$/, "bag", 4],
  [/\b(?:pasta|spaghetti|penne|macaroni|linguine|fettuccine)$/, "box", 4],
  [/^(?!.*\bgreen\b).*\b(?:beans|chickpeas)$/, "can", 1],
  [/\b(?:sauce|salsa|mayo|mayonnaise|mustard|ketchup|jam|honey|syrup|dressing|vinegar|hummus|pesto)$/, "jar", 4],
  [/\b(?:powder|collagen|cocoa)$/, "container", 8],
  [/\b(?:beef|chicken|turkey|pork|lamb|ham|bacon|salmon|shrimp|tuna|fish)$/, "pack", 4],
];
export function naturalUnit(name: string): { unit: string; per: number } | null {
  const plain = name.toLowerCase().replace(/\([^)]*\)|,.*$/g, " ").replace(/\s+/g, " ").trim();
  const found = NATURAL.find(([food]) => food.test(plain));
  return found ? { unit: found[1], per: found[2] } : null;
}

const IRREGULAR_PLURAL: Record<string, string> = {
  potato: "potatoes",
  tomato: "tomatoes",
  loaf: "loaves",
  leaf: "leaves",
  knife: "knives",
};

function pluralizeNoun(noun: string, qty: number): string {
  if (qty <= 1) return noun;
  const lower = noun.toLowerCase();
  if (IRREGULAR_PLURAL[lower]) {
    const plural = IRREGULAR_PLURAL[lower];
    return noun[0] === noun[0].toUpperCase() ? plural[0].toUpperCase() + plural.slice(1) : plural;
  }
  if (/(s|x|z|ch|sh)$/i.test(noun)) return noun;
  if (/[^aeiou]y$/i.test(noun)) return `${noun.slice(0, -1)}ies`;
  return `${noun}s`;
}

function groceryCountNoun(name: string): string | null {
  // The size in brackets is not what is counted.
  const trimmed = name.replace(/\([^)]*\)/g, " ").trim();
  if (!trimmed) return null;
  const words = trimmed.split(/\s+/);
  const last = words.at(-1) ?? trimmed;
  const prev = words.at(-2) ?? "";
  if (/^(cakes?|potatoes?|potato)$/i.test(last) && prev) return `${prev} ${last}`;
  return last;
}

function singularizeNoun(noun: string): string {
  const lower = noun.toLowerCase();
  if (lower === "potatoes") return noun.slice(0, -2);
  if (lower === "tomatoes") return noun.slice(0, -2);
  if (/ies$/i.test(noun)) return `${noun.slice(0, -3)}y`;
  if (/s$/i.test(noun) && !/ss$/i.test(noun)) return noun.slice(0, -1);
  return noun;
}

/** Grocery list amounts always carry a unit or count noun, e.g. "7 links", "2 bananas". */
export function formatGroceryQty(qty: number, unit: string, name: string): string {
  if (unit !== "count") return formatQty(qty, unit);
  const natural = naturalUnit(name);
  if (natural) return formatQty(Math.max(1, Math.ceil(qty / natural.per)), natural.unit);
  const noun = groceryCountNoun(name);
  const amount = formatQty(qty, "count");
  if (!noun) return amount;
  if (noun.includes(" ")) {
    const parts = noun.split(/\s+/);
    const last = parts.at(-1)!;
    const head = parts.slice(0, -1).join(" ");
    const singular = singularizeNoun(last);
    const word = qty === 1 ? singular : pluralizeNoun(singular, qty);
    return `${amount} ${head} ${word}`.toLowerCase();
  }
  const singular = singularizeNoun(noun);
  const word = qty === 1 ? singular : pluralizeNoun(singular, qty);
  return `${amount} ${word}`.toLowerCase();
}

/** Accepts "178.6" or "178,6"; anything else is null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  return /^\d+(\.\d*)?$/.test(t) ? Number(t) : null;
}

/** Plausible body-weight range, used by the quiz and the weigh-in card. */
export const isPlausibleWeightKg = (kg: number) => kg >= 35 && kg <= 320;

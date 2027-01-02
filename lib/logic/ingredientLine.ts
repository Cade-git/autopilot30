import type { Aisle, Ingredient } from "../types";

/** Reads one ingredient line, as people and recipe sites write them: "1 1/2 cups flour, sifted". */

/** Shelf foods whose names contain a fresh food, such as chicken broth and peanut butter. */
const SHELF = /\b(broth|stock|bouillon|powder|powdered|sauce|paste|canned|dried|flakes|seasoning|vinegar|extract|chips|crackers|noodles?|breadcrumbs?|bread crumbs?|mayonnaise|(?:peanut|almond|cashew|nut|cookie) butter|(?:coconut|almond|oat|soy|condensed|evaporated) milk|coconut cream|cream of|ground (?:black|white) pepper|black pepper|white pepper|peppercorns?|cocoa|eggplant|frozen)\b/;

export function guessAisle(name: string): Aisle {
  const n = name.toLowerCase();
  if (/\beggplants?\b/.test(n)) return "produce";
  if (SHELF.test(n)) return "pantry_frozen";
  if (/(chicken|turkey|beef|pork|steak|salmon|tuna|shrimp|fish|sausage|bacon|\bham\b|deli|lamb|prosciutto|chorizo|mince\b|cod\b|tilapia)/.test(n)) return "meat_deli";
  if (/(milk|yogurt|cheese|\beggs?\b|butter(?!nut)|cream|cottage|mozzarella|parmesan|cheddar|feta|ricotta|ghee)/.test(n)) return "dairy_eggs";
  if (/(lettuce|spinach|tomato|onion|pepper|berry|berries|banana|apple|avocado|broccoli|carrot|potato|herb|cilantro|garlic|lemon|lime|cucumber|zucchini|mushroom|celery|kale|cabbage|ginger|parsley|basil|thyme|rosemary|scallion|shallot|squash|cauliflower|asparagus|orange|mango|green beans|leek|arugula|jalape|\bcorn on|\bdill\b|\bmint\b|chives)/.test(n)) return "produce";
  return "pantry_frozen";
}

const UNITS: [string, string][] = [
  ["tablespoons?|tbsps?|tbs|tbl", "tbsp"],
  ["teaspoons?|tsps?", "tsp"],
  ["pounds?|lbs?", "lb"],
  ["ounces?|oz", "oz"],
  ["cups?", "cup"],
  ["kilograms?|kgs?", "kg"],
  ["grams?|gr|g", "g"],
  ["milliliters?|millilitres?|mls?", "ml"],
  ["liters?|litres?|l", "liter"],
  ["pints?", "pint"],
  ["quarts?|qts?", "quart"],
  ["cloves?", "clove"],
  ["slices?", "slice"],
  ["cans?|tins?", "can"],
  ["jars?", "jar"],
  ["scoops?", "scoop"],
  ["bags?", "bag"],
  ["bottles?", "bottle"],
  ["pouch(?:es)?", "pouch"],
  ["packages?|pkgs?|packets?|packs?", "package"],
  ["sticks?", "stick"],
  ["bunch(?:es)?", "bunch"],
  ["heads?", "head"],
  ["stalks?|ribs?", "stalk"],
  ["sprigs?", "sprig"],
  ["handfuls?", "handful"],
  ["pinch(?:es)?", "pinch"],
  ["dash(?:es)?", "dash"],
  ["count|each|pieces?|pcs?", "count"],
];
const CANONICAL = UNITS.map(([pattern, unit]) => [new RegExp(`^(?:${pattern})\\.?$`, "i"), unit] as const);
const UNIT = `fl(?:uid)?\\.? ?oz|fluid ounces?|${UNITS.map(([pattern]) => pattern).join("|")}`;

export function canonicalRecipeUnit(unit: string): string {
  const raw = unit.trim();
  if (/^T$/.test(raw)) return "tbsp";
  if (/^t$/.test(raw)) return "tsp";
  if (/^fl/i.test(raw)) return "fl oz";
  return CANONICAL.find(([pattern]) => pattern.test(raw))?.[1] ?? (raw.toLowerCase() || "count");
}

const GLYPHS: Record<string, string> = {
  "¼": "1/4", "½": "1/2", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6", "⅚": "5/6",
};
const WORDS: Record<string, string> = { a: "1", an: "1", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", half: "1/2" };

/** "1 1/2", "1-1/2", "1 and 1/2", "1/2", "1,500", "1.5" and "1,5". */
const NUMBER = "\\d+(?:\\s+|-|\\s+and\\s+)\\d+/\\d+|\\d+/\\d+|[1-9]\\d{0,2}(?:,\\d{3})+(?!\\d)|\\d+(?:[.,]\\d+)?";
const AMOUNT = new RegExp(`^(${NUMBER})(?:\\s*(?:-|to|or)\\s*(?:${NUMBER}))?\\s*(?:x\\s*)?`, "i");
const LEADING_UNIT = new RegExp(`^(${UNIT})\\b\\.?\\s*`, "i");
/** After the comma, these say how to prepare the food, not what it is. */
const PREP = /^(?:very |finely |thinly |roughly |coarsely |freshly |lightly |well |about |cut|chopped|minced|diced|sliced|grated|shredded|peeled|crushed|cubed|halved|quartered|rinsed|drained|softened|melted|divided|beaten|packed|sifted|toasted|cooked|uncooked|torn|trimmed|seeded|deseeded|pitted|cored|mashed|juiced|zested|julienned|crumbled|thawed|warmed|room|at room|to taste|to serve|for |plus |or |optional|as needed|if |preferably|such as|like |separated|patted|and |with |i used|see note|stems|white and|at least|cold|warm|leaves|removed)/i;

export function toNumber(raw: string): number {
  const mixed = /^(?:(\d+)(?:\s+|-|\s+and\s+))?(\d+)\/(\d+)$/i.exec(raw);
  if (mixed) return Number(mixed[3]) ? Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3]) : NaN;
  if (/^[1-9]\d{0,2}(?:,\d{3})+$/.test(raw)) return Number(raw.replaceAll(",", ""));
  return Number(raw.replace(",", "."));
}

const VAGUE = /^(?:(?:the|your|any|some|other|main|extra|additional|remaining|wet|dry|cooking|warm|hot|cold) )*(?:liquids?|ingredients?|toppings?|garnish(?:es)?|fillings?|mixtures?|powders?|add[- ]?ins?|mix[- ]?ins?|unknown(?: \w+)?)(?: (?:of|to) (?:your )?(?:choice|taste|liking|choosing))?$/i;
/** "Liquid" and "toppings" say nothing a person could buy. */
export const isVagueFood = (name: string) => VAGUE.test(name.replace(/\([^)]*\)|,.*$/g, " ").replace(/\s+/g, " ").trim());

export interface IngredientLine {
  name: string;
  /** Null when the line gives no amount, such as "salt to taste". */
  quantity: number | null;
  unit: string;
}

export function readIngredientLine(line: string): IngredientLine | null {
  let rest = line.slice(0, 400)
    .replace(/[\u00a0\u2009\u202f]/g, " ").replace(/[\u2013\u2014]/g, "-").replace(/\u2044/g, "/")
    .replace(/(\d)?\s*([¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])/g, (_, whole: string | undefined, glyph: string) => `${whole ? `${whole} ` : ""}${GLYPHS[glyph]} `)
    .replace(/^[\s\-*•▢☐]+/, "").replace(/\s+/g, " ").trim()
    .replace(/^(?=(?:pinch|dash|handful|sprinkle) of )/i, "a ");
  if (!rest) return null;
  rest = rest.replace(/^(?:about|approx(?:imately)?\.?|around)\s+/i, "")
    .replace(/^(a|an|one|two|three|four|five|six|half)\s+(?:an? )?(?=\S)/i, (_, word: string) => `${WORDS[word.toLowerCase()]} `);
  let quantity: number | null = null;
  let unit = "count";
  const amount = AMOUNT.exec(rest);
  if (amount) {
    const value = toNumber(amount[1]);
    if (Number.isFinite(value) && value > 0) {
      quantity = value;
      rest = rest.slice(amount[0].length);
      // "1 (14.5 oz) can tomatoes": the size in brackets is not the amount.
      rest = rest.replace(/^\([^)]*\)\s*/, "").replace(/^-?\s*(?=\S)/, "");
      const found = LEADING_UNIT.exec(rest) ?? /^([Tt])\s+/.exec(rest);
      if (found) {
        unit = canonicalRecipeUnit(found[1]);
        rest = rest.slice(found[0].length).replace(/^\/\s*\d[\d.,/ ]*\s*[a-z]+\.?\s+/i, "");
      } else {
        // "2 14-oz cans beans" and "2 x 400g tins": again a size, then what to count.
        const sized = new RegExp(`^\\d+(?:[.,]\\d+)?[ -]?(?:${UNIT})\\.?[ -]+(${UNIT})\\b\\s*`, "i").exec(rest);
        if (sized) {
          unit = canonicalRecipeUnit(sized[1]);
          rest = rest.slice(sized[0].length);
        }
      }
    }
  }
  let name = rest.replace(/\([^()]*\)/g, " ").replace(/[()]/g, " ").replace(/\*+/g, " ").replace(/^\s*(?:of|x)\s+/i, "").replace(/^\s*(?:heaping|heaped|level|scant)\s+/i, "");
  const parts = name.split(",");
  const cut = parts.findIndex((part, i) => i > 0 && PREP.test(part.trim()));
  if (cut > 0) name = parts.slice(0, cut).join(",");
  name = name.replace(/\s+(?:to taste|as needed|for (?:serving|garnish|frying|greasing|the pan)|optional)\b.*$/i, "").replace(/\s*(?:\+|,? plus) (?:some |a little )?(?:more|extra)\b.*$/i, "").replace(/\s+/g, " ").replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "");
  if (!name || !/\p{L}/u.test(name)) return null;
  // "3 garlic cloves" and "3 cloves garlic" are the same thing to buy.
  if (unit === "count" && quantity !== null && /^garlic cloves?$/i.test(name)) return { name: "garlic", quantity, unit: "clove" };
  return { name: name.slice(0, 60).trim(), quantity, unit };
}

const STARTS_WITH_AMOUNT = /^(?:about |approx\.? |around )?(?:\d|[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]|(?:an?|one|two|three|four|five|six|half) \S)/i;
/** Spices people write together after one amount. */
const SPICE = /^(?:(?:ground|dried|smoked|sweet|hot|fresh|whole) )*(?:cumin|coriander|paprika|oregano|thyme|rosemary|basil|parsley|sage|turmeric|cinnamon|nutmeg|cloves|cardamom|allspice|cayenne|chili powder|chilli powder|curry powder|garam masala|garlic powder|onion powder|red pepper flakes|chili flakes|fennel|dill|bay leaves|ginger|salt|pepper|black pepper)(?: (?:powder|seeds?|pepper|flakes))?$/i;

/** Commas and semicolons outside brackets. "1,500 g" and "1,5 cups" hold no comma of this kind. */
function splitTopLevel(text: string): string[] {
  const parts = [""];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    if (!depth && (c === ";" || (c === "," && !(/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? ""))))) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * One line can hold a whole list: "1 onion, 2 carrots, 1 tsp cumin", or "1 tsp each cumin and coriander". Gives a line
 * for each food, or the line itself when it is a single ingredient.
 */
export function splitIngredientList(line: string): string[] {
  const clean = line.replace(/^[\s\-*•▢☐]+/, "").trim();
  if (/^\d+[.)]\s/.test(clean) || !STARTS_WITH_AMOUNT.test(clean)) return [line];
  const parts = splitTopLevel(clean);
  const amounts = parts.filter((part) => STARTS_WITH_AMOUNT.test(part) && readIngredientLine(part)).length;
  if (parts.length > 1 && amounts > 1) {
    const out: string[] = [];
    for (const part of parts) {
      const food = part.replace(/^and /i, "");
      // "1 onion, diced, 2 carrots": the cut belongs to the onion.
      if (out.length && !STARTS_WITH_AMOUNT.test(food) && PREP.test(food)) out[out.length - 1] += `, ${food}`;
      else out.push(...splitSpices(food));
    }
    return out;
  }
  return splitSpices(clean);
}

function splitSpices(line: string): string[] {
  const amount = AMOUNT.exec(line);
  const unit = amount && LEADING_UNIT.exec(line.slice(amount[0].length));
  if (!amount || !unit) return [line];
  const lead = line.slice(0, amount[0].length + unit[0].length).trim();
  const rest = line.slice(amount[0].length + unit[0].length).replace(/^(?:each|of|each of)(?: of)?:? /i, "");
  const foods = rest.split(/\s*(?:,|&|\band\b|\+)\s*/i).filter(Boolean);
  const each = rest.length < line.length - (amount[0].length + unit[0].length) && /^each\b/i.test(line.slice(amount[0].length + unit[0].length));
  if (foods.length < 2 || !(each ? foods.every((food) => food.split(" ").length <= 3) : foods.every((food) => SPICE.test(food)))) return [line];
  if (foods.every((food) => /^(?:(?:ground|black|sea|kosher) )*(?:salt|pepper)$/i.test(food))) return [line];
  return foods.map((food) => `${lead} ${food}`);
}

/** The same line as a recipe ingredient. A missing amount becomes 1, for the person to check. */
export function toIngredient(line: string): Ingredient | null {
  const read = readIngredientLine(line);
  return read && { name: read.name, qty: read.quantity ?? 1, unit: read.unit, aisle: guessAisle(read.name) };
}

import { canonicalRecipeUnit } from "./ingredientLine";
import { normalizeFoodTerm } from "./foodPrefs";
import type { Aisle, GroceryItem } from "../types";

/**
 * Library meals name each food one way. A person's own recipes write "2 large onions, diced" or "1.5 lb boneless chicken
 * breasts". This puts the same food on one line, in one unit, before the list is rounded.
 */

export interface GroceryUse {
  name: string;
  qty: number;
  unit: string;
  aisle: Aisle;
  mealId: string;
  /** From the person's own recipe. */
  own: boolean;
}

const EXTRA = /\b(fresh|freshly|large|medium|small|extra[- ]large|extra[- ]virgin|extra|lean|boneless|skinless|skin[- ]on|bone[- ]in|chopped|minced|sliced|grated|shredded|peeled|cubed|halved|trimmed|cooked|uncooked|raw|ripe|organic|finely|thinly|roughly|coarsely|coarse|packed|softened|melted|cold|warm|unsalted|salted|kosher|sea|table|plain|all[- ]purpose|low[- ]sodium|reduced[- ]sodium|good[- ]quality|store[- ]bought|virgin|optional)\b/g;
const SAME: [RegExp, string][] = [
  [/^(?:scallion|spring onion|green onion)$/, "green onion"],
  [/^(?:yellow|white|brown|sweet) onion$/, "onion"],
  [/^parmesan cheese$|^parmigiano.*$/, "parmesan"],
  [/^cheddar cheese$/, "cheddar"],
  [/^feta cheese$/, "feta"],
  [/^mozzarella cheese$/, "mozzarella"],
  [/^garlic clove$|^clove garlic$/, "garlic"],
  [/^(?:ground )?(?:black )?pepper$/, "black pepper"],
  [/^coriander leaf$/, "cilantro"],
  [/^chicken breast (?:fillet|half|tender)$/, "chicken breast"],
];

/** One name for one food: "Large yellow onions" and "onion" are both "onion". */
export function foodKey(name: string): string {
  // "3 large peppers" are vegetables. "Pepper" alone is the spice.
  if (/^(?:(?:extra[- ])?(?:large|medium|small) peppers?|(?:fresh |sliced |chopped |diced )*peppers)$/i.test(name.replace(/\([^)]*\)|,.*$/g, "").trim())) return "bell pepper";
  const base = normalizeFoodTerm(name.replace(/\([^)]*\)/g, " ").toLowerCase().replace(EXTRA, " ")).replace(/[^a-z0-9%&' -]/g, " ");
  const short = base.replace(EXTRA, " ").replace(/\s+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "");
  const key = short || normalizeFoodTerm(name).replace(/[^a-z0-9%&' -]/g, " ").trim();
  return SAME.find(([pattern]) => pattern.test(key))?.[1] ?? key;
}

const ML: Record<string, number> = { tsp: 5, tbsp: 15, "fl oz": 30, cup: 240, pint: 480, quart: 960, ml: 1, liter: 1000 };
const G: Record<string, number> = { oz: 28.35, lb: 453.6, g: 1, kg: 1000 };
/** Cans of diced and of crushed tomatoes are different things to buy, so prepared foods keep their full name. */
const PACKED = new Set(["can", "jar", "bag", "bottle", "package", "pouch"]);
/** Nobody measures these for a shopping list. */
const TO_TASTE = /^(?:salt|black pepper|white pepper|salt and (?:black )?pepper|salt & (?:black )?pepper)$/;
const NOT_BOUGHT = /^(?:(?:boiling |hot |ice |tap |pasta |cooking )*water|ice|ice cube|cooking spray)$/;

const family = (unit: string) => (unit in ML ? "volume" : unit in G ? "weight" : unit);
const inFamily = (qty: number, unit: string) => qty * (ML[unit] ?? G[unit] ?? 1);
const step = (qty: number, size: number) => Math.max(size, Math.ceil(qty / size - 1e-6) * size);

/** The clearest unit for a total, rounded up to something you can shop for. */
function shopAmount(total: number, kind: string, metric: boolean): { qty: number; unit: string } {
  if (kind === "weight") {
    if (metric) return total >= 1000 ? { qty: step(total / 1000, 0.25), unit: "kg" } : { qty: step(total, 25), unit: "g" };
    return total >= G.lb ? { qty: step(total / G.lb, 0.25), unit: "lb" } : { qty: step(total / G.oz, 1), unit: "oz" };
  }
  if (kind === "volume") {
    if (metric) return total >= 1000 ? { qty: step(total / 1000, 0.25), unit: "liter" } : { qty: step(total, 25), unit: "ml" };
    if (total < ML.tbsp) return { qty: step(total / ML.tsp, 0.25), unit: "tsp" };
    return total < ML.cup / 4 ? { qty: step(total / ML.tbsp, 0.5), unit: "tbsp" } : { qty: step(total / ML.cup, 0.25), unit: "cup" };
  }
  return { qty: step(total, 1), unit: kind };
}

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Foods from a person's own recipes, merged. Where a library meal needs the same food, the use is returned in `library`
 * under the library's name and unit instead, so the two add up on one line and its check mark stays.
 */
export function mergeOwnFoods(uses: readonly GroceryUse[], isChecked: (key: string) => boolean): { library: GroceryUse[]; items: GroceryItem[] } {
  const library = uses.filter((use) => !use.own);
  const known = new Map<string, GroceryUse>();
  for (const use of library) {
    const key = `${foodKey(use.name)}|${family(use.unit)}`;
    if (!known.has(key)) known.set(key, use);
  }
  const groups = new Map<string, { uses: GroceryUse[]; kind: string }>();
  for (const use of uses.filter((u) => u.own)) {
    const unit = canonicalRecipeUnit(use.unit);
    const food = foodKey(use.name);
    if (NOT_BOUGHT.test(food)) continue;
    const kind = TO_TASTE.test(food) ? "to taste" : family(unit);
    const same = known.get(`${food}|${kind}`);
    if (same) {
      library.push({ ...use, name: same.name, unit: same.unit, aisle: same.aisle, qty: kind === same.unit ? use.qty : inFamily(use.qty, unit) / inFamily(1, same.unit) });
      continue;
    }
    const key = `${PACKED.has(unit) ? normalizeFoodTerm(use.name).replace(/[^a-z0-9%&' -]/g, " ").trim() : food}|${kind}`;
    const group = groups.get(key) ?? { uses: [], kind };
    group.uses.push({ ...use, unit });
    groups.set(key, group);
  }
  const items = [...groups].map(([key, { uses: all, kind }]): GroceryItem => {
    const total = all.reduce((sum, use) => sum + inFamily(use.qty, use.unit), 0);
    const metric = all.every((use) => ["g", "kg", "ml", "liter"].includes(use.unit));
    const amount = kind === "to taste" ? { qty: 1, unit: "to taste" } : shopAmount(total, kind, metric);
    // The shortest way anyone wrote it reads best on a list.
    const name = all.map((use) => use.name.trim()).sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    return { key, name: upperFirst(name), ...amount, aisle: all[0].aisle, checked: isChecked(key), mealIds: [...new Set(all.map((use) => use.mealId))] };
  });
  return { library, items };
}

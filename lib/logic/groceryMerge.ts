import { normalizeFoodTerm } from "./foodPrefs";

/**
 * Library meals name each food one way. A person's own recipes write "2 large onions, diced" or "1.5 lb boneless chicken
 * breasts". This gives the same food the same name, so lib/logic/storeFoods.ts can add the two up.
 */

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
  [/^(?:ground cumin|cumin powder)$/, "cumin"],
  [/^mayo$/, "mayonnaise"],
  [/^evoo$/, "olive oil"],
  [/^chicken (?:stock|bone broth)$/, "chicken broth"],
  [/^beef (?:stock|bone broth)$/, "beef broth"],
  [/^vegetable stock$|^veggie (?:stock|broth)$/, "vegetable broth"],
  [/^(?:low-fat|0%|2%|non-fat) greek yogurt$/, "greek yogurt"],
  [/^canned tuna(?: in water)?$/, "canned light tuna"],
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

/** Nobody measures these for a shopping list. */
export const TO_TASTE = /^(?:salt|black pepper|white pepper|salt and (?:black )?pepper|salt & (?:black )?pepper)$/;
export const NOT_BOUGHT = /^(?:(?:boiling |hot |ice |tap |pasta |cooking )*water|ice|ice cube|cooking spray)$/;

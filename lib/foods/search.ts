import { searchCuratedFoods, type FoodHit } from "../data/foods";
import { cachedFoods, cacheFoods, mayAsk } from "../server/foodCache";
import { dedupeFoods, hasNutrition, isBarcode, normalizeOffFood, normalizeUsdaFood, OFF_FIELDS, OFF_USER_AGENT } from "./normalize";

const TTL_MS = 15 * 60_000;
/** After a food database failed: long enough to calm things down, short enough to recover soon. */
const FAILED_TTL_MS = 60_000;
const MAX_REMEMBERED = 2000;
const TIMEOUT_MS = 4000;
const USDA_TYPES = ["Branded", "Foundation", "SR Legacy", "Survey (FNDDS)"];
const OFF_SEARCH_URL = "https://search.openfoodfacts.org/search";

/** `complete` is false when a food database could not be asked, so there may be more to find later. */
export interface FoodAnswer { foods: FoodHit[]; complete: boolean }
type Found = FoodAnswer & {
  /** How long all servers may use it. Nothing from an outage is shared. */
  shareMinutes: number;
};
const DAY_MINUTES = 24 * 60;
/** One of two food databases answered. */
const PARTIAL_MINUTES = 30;

const memory = new Map<string, { until: number; answer: FoodAnswer }>();
const running = new Map<string, Promise<FoodAnswer>>();

export function clearFoodSearchCache(): void {
  memory.clear();
  running.clear();
}

/**
 * This server's memory first, then the cache all servers share, then the food databases. People who ask the same
 * thing at the same moment wait for one answer.
 */
async function remembered(key: string, find: () => Promise<Found>): Promise<FoodAnswer> {
  const known = memory.get(key);
  if (known && known.until > Date.now()) return known.answer;
  const already = running.get(key);
  if (already) return already;
  const work = (async () => {
    const shared = await cachedFoods(key);
    const found = shared ? null : await find();
    if (found?.shareMinutes) await cacheFoods(key, found.foods, found.shareMinutes);
    const answer = { foods: shared ?? found!.foods, complete: found?.complete ?? true };
    memory.delete(key);
    if (memory.size >= MAX_REMEMBERED) memory.delete(memory.keys().next().value!);
    memory.set(key, { until: Date.now() + (answer.complete ? TTL_MS : FAILED_TTL_MS), answer });
    return answer;
  })();
  running.set(key, work);
  try {
    return await work;
  } finally {
    running.delete(key);
  }
}

/** The answer, "missing" when there is no such thing, or null when the food database can't be asked. */
async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown | "missing" | null> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (res.status === 404) return "missing";
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const listOf = (json: unknown, field: string): unknown[] | null => {
  const list = typeof json === "object" && json !== null ? (json as Record<string, unknown>)[field] : null;
  return Array.isArray(list) ? list : null;
};
const isHit = (hit: FoodHit | null): hit is FoodHit => !!hit;

/** Null, here and below, when the food database could not be asked. Our limits stay under the ones it sets, counted over all servers. */
async function searchUsda(query: string): Promise<FoodHit[] | null> {
  const key = process.env.USDA_FDC_API_KEY;
  // 1,000 an hour with a key of our own, 30 with the public one.
  if (!(await mayAsk("usda", key ? 900 : 25, 3600))) return null;
  const params = new URLSearchParams({ api_key: key || "DEMO_KEY", query, pageSize: "12", dataType: USDA_TYPES.join(",") });
  return listOf(await fetchJson(`https://api.nal.usda.gov/fdc/v1/foods/search?${params}`), "foods")?.map(normalizeUsdaFood).filter(isHit) ?? null;
}

async function searchOff(query: string): Promise<FoodHit[] | null> {
  if (!(await mayAsk("off-search", 9, 60))) return null;
  const params = new URLSearchParams({ q: query, page_size: "10" });
  return listOf(await fetchJson(`${OFF_SEARCH_URL}?${params}`, { "User-Agent": OFF_USER_AGENT }), "hits")?.map(normalizeOffFood).filter(isHit) ?? null;
}

async function askOffBarcode(barcode: string): Promise<FoodHit[] | null> {
  if (!(await mayAsk("off-product", 14, 60))) return null;
  // Only the fields we use: never the photos, which have a licence of their own.
  const json = await fetchJson(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${OFF_FIELDS}`, { "User-Agent": OFF_USER_AGENT });
  if (json === null) return null;
  const hit = hasNutrition(json) ? normalizeOffFood(json) : null;
  return hit ? [hit] : [];
}

/** One packaged food by its barcode. Empty when Open Food Facts doesn't have it or has no nutrition facts for it. */
export const lookupBarcode = (barcode: string): Promise<FoodAnswer> =>
  remembered(`b:${barcode}`, async () => {
    const foods = await askOffBarcode(barcode);
    return { foods: foods ?? [], complete: foods !== null, shareMinutes: foods ? DAY_MINUTES : 0 };
  });

/** USDA text search first; Open Food Facts Search-a-licious for text and v2 for barcodes. Curated foods fill gaps. */
export async function findFoods(query: string): Promise<FoodAnswer> {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (q.length < 2) return { foods: [], complete: true };
  return remembered(`q:${q}`, async () => {
    const barcode = isBarcode(q);
    const [first, second] = await Promise.all(
      barcode ? [lookupBarcode(q).then((a) => (a.complete ? a.foods : null)), searchUsda(q)] : [searchUsda(q), searchOff(q)],
    );
    const remote = [...(first ?? []), ...(second ?? [])];
    const answered = [first, second].filter((list) => list !== null).length;
    return {
      shareMinutes: [0, PARTIAL_MINUTES, DAY_MINUTES][answered],
      foods: barcode ? dedupeFoods(remote, 18) : dedupeFoods([...remote, ...searchCuratedFoods(q)], 18, q),
      complete: answered === 2,
    };
  });
}

export const searchFoods = async (query: string): Promise<FoodHit[]> => (await findFoods(query)).foods;

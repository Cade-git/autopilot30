import { searchCuratedFoods, type FoodHit } from "../data/foods";
import { dedupeFoods, isBarcode, normalizeOffFood, normalizeUsdaFood, OFF_FIELDS, OFF_USER_AGENT } from "./normalize";

const TTL_MS = 15 * 60_000;
const TIMEOUT_MS = 4000;
const cache = new Map<string, { at: number; hits: FoodHit[] }>();
const USDA_TYPES = ["Branded", "Foundation", "SR Legacy", "Survey (FNDDS)"];
const OFF_SEARCH_URL = "https://search.openfoodfacts.org/search";

export function cachedFoodSearch(query: string): FoodHit[] | null {
  const key = query.trim().toLowerCase();
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.hits;
}

export function rememberFoodSearch(query: string, hits: FoodHit[]): void {
  cache.set(query.trim().toLowerCase(), { at: Date.now(), hits });
}

export function clearFoodSearchCache(): void {
  cache.clear();
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown | null> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function searchUsda(query: string): Promise<FoodHit[]> {
  const key = process.env.USDA_FDC_API_KEY || "DEMO_KEY";
  const params = new URLSearchParams({
    api_key: key,
    query,
    pageSize: "12",
    dataType: USDA_TYPES.join(","),
  });
  const json = await fetchJson(`https://api.nal.usda.gov/fdc/v1/foods/search?${params}`);
  const foods = typeof json === "object" && json !== null && Array.isArray((json as { foods?: unknown }).foods)
    ? (json as { foods: unknown[] }).foods
    : [];
  return foods.map(normalizeUsdaFood).filter((hit): hit is FoodHit => !!hit);
}

async function lookupOffBarcode(barcode: string): Promise<FoodHit[]> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`;
  const json = await fetchJson(url, { "User-Agent": OFF_USER_AGENT });
  const hit = normalizeOffFood(json);
  return hit ? [hit] : [];
}

async function searchOff(query: string): Promise<FoodHit[]> {
  const params = new URLSearchParams({ q: query, page_size: "10" });
  const json = await fetchJson(`${OFF_SEARCH_URL}?${params}`, { "User-Agent": OFF_USER_AGENT });
  const hits = typeof json === "object" && json !== null && Array.isArray((json as { hits?: unknown }).hits)
    ? (json as { hits: unknown[] }).hits
    : [];
  return hits.map(normalizeOffFood).filter((hit): hit is FoodHit => !!hit);
}

/** USDA text search first; Open Food Facts Search-a-licious for text and v2 for barcodes. Curated foods fill gaps. */
export async function searchFoods(query: string): Promise<FoodHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const cached = cachedFoodSearch(q);
  if (cached) return cached;

  const remoteJobs = isBarcode(q)
    ? [lookupOffBarcode(q), searchUsda(q)]
    : [searchUsda(q), searchOff(q)];
  const settled = await Promise.allSettled(remoteJobs);
  const remote = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const hits = isBarcode(q)
    ? dedupeFoods(remote, 18)
    : dedupeFoods([...remote, ...searchCuratedFoods(q)], 18, q);
  rememberFoodSearch(q, hits);
  return hits;
}

import type { FoodHit } from "../data/foods";
import { accountsReady } from "./env";
import { db } from "./supabase";

/**
 * The shared 24-hour food cache (food_cache) and the budget for asking the food databases. Search has to work
 * without either, so a database that is down or not set up yet only means asking USDA and Open Food Facts directly.
 */
async function quietly<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
  if (!accountsReady()) return otherwise;
  try {
    return await work();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The food cache did not answer");
    return otherwise;
  }
}

export const cachedFoods = (key: string) => quietly(() => db<FoodHit[] | null>("get_cached_foods", { p_key: key }), null);
export const cacheFoods = (key: string, foods: FoodHit[], minutes: number) =>
  quietly(async () => void (await db("cache_foods", { p_key: key, p_foods: foods, p_minutes: minutes })), undefined);

/** Counts one request to a food database, over all servers. False when its limit is used up. */
export const mayAsk = (source: string, max: number, seconds: number) =>
  quietly(() => db<boolean>("take_attempt", { p_key: `food|${source}`, p_max: max, p_seconds: seconds }), true);

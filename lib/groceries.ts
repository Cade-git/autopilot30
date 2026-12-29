import { PLAN_DAYS } from "./config";
import { isCustomRecipeId, looksLikeRecipeInstruction } from "./logic/customRecipes";
import { mergeOwnFoods, type GroceryUse } from "./logic/groceryMerge";
import { getMeal } from "./plan";
import { dayPortions } from "./portions";
import type { Aisle, DailyPlan, GroceryItem } from "./types";

export const AISLES: { id: Aisle; label: string }[] = [
  { id: "meat_deli", label: "Meat & Deli" },
  { id: "dairy_eggs", label: "Dairy & Eggs" },
  { id: "produce", label: "Produce" },
  { id: "pantry_frozen", label: "Pantry & Frozen" },
];

export const WEEK_COUNT = Math.ceil(PLAN_DAYS / 7);
export const weekIndexFor = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

export function weekRange(weekIndex: number): { from: number; to: number } {
  return { from: weekIndex * 7 + 1, to: Math.min(weekIndex * 7 + 7, PLAN_DAYS) };
}

export const checkKey = (weekIndex: number, itemKey: string) => `${weekIndex}:${itemKey}`;

function roundQty(qty: number, unit: string): number {
  if (unit === "oz") return Math.max(1, Math.round(qty));
  if (unit === "cup" || unit === "tbsp" || unit === "tsp") return Math.max(0.25, Math.round(qty * 4) / 4);
  // Whole things you can't buy half of. The epsilon hides float noise from summing.
  return Math.ceil(qty - 1e-9);
}

const TBSP_PER_CUP = 16;
const YOGURT_CUP_NAME = "Greek yogurt cup (5.3 oz)";
const STAPLE_NAME = /\b(salt|pepper|garlic powder|cinnamon|turmeric|curry powder|seasoning|spice|spices)\b/i;
const FRESH_PEPPER = /\b(bell|sweet|red|green|yellow|orange|chili|chile|banana|poblano|serrano|habanero|jalape[nñ]o) pepper\b(?! flakes)/i;
const SMALL_STAPLE = /\b(seasoning|honey|olive oil|oil)\b/i;

/** Store-friendly label: name on the left, quantity on the right. Package cups stay a count. */
export function tidyGroceryItem(item: GroceryItem): GroceryItem {
  if (item.name !== YOGURT_CUP_NAME) return item;
  return { ...item, name: "Greek yogurt (5.3 oz)", unit: "count" };
}

/** 8 tbsp or more reads more clearly as cups, rounded to the nearest ¼ cup. */
export function tbspToCups(item: GroceryItem): GroceryItem {
  if (item.unit !== "tbsp" || item.qty < 8) return item;
  const cups = Math.max(0.25, Math.round((item.qty / TBSP_PER_CUP) * 4 + 1e-9) / 4);
  return {
    ...item,
    qty: cups,
    unit: "cup",
    key: `${item.name.trim().toLowerCase()}|cup`,
  };
}

export function isPantryStaple(item: GroceryItem): boolean {
  if (FRESH_PEPPER.test(item.name)) return false;
  if (STAPLE_NAME.test(item.name)) return true;
  return item.unit === "tsp" && item.qty <= 1 && SMALL_STAPLE.test(item.name);
}

/** Drop instruction lines and other non-food rows that leaked into saved recipes. */
export function isShopableGroceryName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 48) return false;
  if (looksLikeRecipeInstruction(trimmed)) return false;
  if (/[.!?](?:\s|$)/.test(trimmed) && trimmed.split(/\s+/).length >= 5) return false;
  return true;
}

export function splitPantryStaples(items: GroceryItem[]): { mains: GroceryItem[]; staples: GroceryItem[] } {
  const staples = items.filter(isPantryStaple);
  const mains = items.filter((item) => !isPantryStaple(item));
  return { mains, staples };
}

/**
 * Same ingredient listed as both cups and tablespoons becomes one cup amount.
 * 16 tbsp = 1 cup. Checks on either old key stay ticked.
 */
export function consolidateGroceryUnits(
  items: GroceryItem[],
  weekIndex: number,
  checks: Record<string, boolean>,
): GroceryItem[] {
  const cups = new Map<string, GroceryItem>();
  const tbsps = new Map<string, GroceryItem>();
  const rest: GroceryItem[] = [];

  for (const item of items) {
    const name = item.name.trim().toLowerCase();
    if (item.unit === "cup") cups.set(name, item);
    else if (item.unit === "tbsp") tbsps.set(name, item);
    else rest.push(item);
  }

  const merged: GroceryItem[] = [...rest];
  const names = new Set([...cups.keys(), ...tbsps.keys()]);
  for (const name of names) {
    const cup = cups.get(name);
    const tbsp = tbsps.get(name);
    if (cup && tbsp) {
      const mealIds = [...cup.mealIds];
      for (const id of tbsp.mealIds) if (!mealIds.includes(id)) mealIds.push(id);
      merged.push({
        ...cup,
        qty: cup.qty + tbsp.qty / TBSP_PER_CUP,
        mealIds,
        checked: cup.checked || tbsp.checked || !!checks[checkKey(weekIndex, tbsp.key)],
      });
    } else {
      merged.push((cup ?? tbsp)!);
    }
  }
  return merged;
}

export function buildGroceryList(
  plan: DailyPlan[],
  weekIndex: number,
  checks: Record<string, boolean>,
  calorieTargetOn: (date: string) => number,
  proteinFloorOn: (date: string) => number = () => 0,
): GroceryItem[] {
  const { from, to } = weekRange(weekIndex);
  const uses: GroceryUse[] = [];
  for (const day of plan) {
    if (day.dayNumber < from || day.dayNumber > to) continue;
    const portions = dayPortions(day, calorieTargetOn(day.date), proteinFloorOn(day.date));
    for (const { slot, mealId, fastFoodOrderId } of day.meals) {
      if (fastFoodOrderId) continue;
      for (const { name, qty, unit, aisle } of getMeal(mealId).ingredients) {
        if (!isShopableGroceryName(name)) continue;
        uses.push({ name, qty: qty * portions[slot].portion, unit, aisle, mealId, own: isCustomRecipeId(mealId) });
      }
    }
  }
  const own = mergeOwnFoods(uses, (key) => !!checks[checkKey(weekIndex, key)]);

  const items = new Map<string, GroceryItem>();
  for (const use of own.library) {
    const key = `${use.name.trim().toLowerCase()}|${use.unit}`;
    const item = items.get(key);
    if (item) {
      item.qty += use.qty;
      if (!item.mealIds.includes(use.mealId)) item.mealIds.push(use.mealId);
    } else {
      items.set(key, { key, name: use.name.trim(), qty: use.qty, unit: use.unit, aisle: use.aisle, checked: !!checks[checkKey(weekIndex, key)], mealIds: [use.mealId] });
    }
  }

  const consolidated = consolidateGroceryUnits([...items.values()], weekIndex, checks).map((item) => {
    const converted = tbspToCups(item);
    if (converted.unit === item.unit) return item;
    return {
      ...converted,
      checked: item.checked || !!checks[checkKey(weekIndex, item.key)] || !!checks[checkKey(weekIndex, converted.key)],
    };
  });
  const mergedCups = consolidateGroceryUnits(consolidated, weekIndex, checks);
  return [...mergedCups
    .map((item) => {
      const rounded = { ...item, qty: roundQty(item.qty, item.unit) };
      const converted = tbspToCups(rounded);
      return tidyGroceryItem({
        ...converted,
        checked: item.checked || !!checks[checkKey(weekIndex, item.key)] || !!checks[checkKey(weekIndex, converted.key)],
      });
    }), ...own.items]
    .sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}

import { PLAN_DAYS } from "./config";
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

/** Store-friendly label: name on the left, quantity and unit on the right. */
export function tidyGroceryItem(item: GroceryItem): GroceryItem {
  if (item.name !== YOGURT_CUP_NAME) return item;
  return { ...item, name: "Greek yogurt (5.3 oz)", unit: "cup" };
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
): GroceryItem[] {
  const { from, to } = weekRange(weekIndex);
  const items = new Map<string, GroceryItem>();

  for (const day of plan) {
    if (day.dayNumber < from || day.dayNumber > to) continue;
    const portions = dayPortions(day, calorieTargetOn(day.date));
    for (const planned of day.meals) {
      if (planned.fastFoodOrderId) continue;
      const { portion } = portions[planned.slot];
      for (const ing of getMeal(planned.mealId).ingredients) {
        const key = `${ing.name.trim().toLowerCase()}|${ing.unit}`;
        const item = items.get(key);
        if (item) {
          item.qty += ing.qty * portion;
          if (!item.mealIds.includes(planned.mealId)) item.mealIds.push(planned.mealId);
        } else {
          items.set(key, {
            key,
            name: ing.name.trim(),
            qty: ing.qty * portion,
            unit: ing.unit,
            aisle: ing.aisle,
            checked: !!checks[checkKey(weekIndex, key)],
            mealIds: [planned.mealId],
          });
        }
      }
    }
  }

  return consolidateGroceryUnits([...items.values()], weekIndex, checks)
    .map((item) => {
      const rounded = { ...item, qty: roundQty(item.qty, item.unit) };
      return tidyGroceryItem(rounded);
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}

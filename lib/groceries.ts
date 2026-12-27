import { PLAN_DAYS } from "./config";
import { ingredientCost, storeAisle } from "./groceryPrices";
import { getMeal } from "./plan";
import { dayPortions } from "./portions";
import type { DailyPlan, GroceryItem, StoreAisle } from "./types";
import { formatQty } from "./units";

/** In the order most stores are walked. */
export const AISLES: { id: StoreAisle; label: string }[] = [
  { id: "produce", label: "Produce" },
  { id: "meat_deli", label: "Meat & Seafood" },
  { id: "dairy_eggs", label: "Dairy & Eggs" },
  { id: "pantry", label: "Pantry & Grains" },
  { id: "frozen", label: "Frozen" },
  { id: "other", label: "Other" },
];

export const WEEK_COUNT = Math.ceil(PLAN_DAYS / 7);
export const weekIndexFor = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

export function weekRange(weekIndex: number): { from: number; to: number } {
  return { from: weekIndex * 7 + 1, to: Math.min(weekIndex * 7 + 7, PLAN_DAYS) };
}

export const checkKey = (weekIndex: number, itemKey: string) => `${weekIndex}:${itemKey}`;

function roundQty(qty: number, unit: string): number {
  if (unit === "oz") return Math.max(1, Math.round(qty));
  if (unit === "g" || unit === "ml") return Math.max(5, Math.round(qty / 5) * 5);
  if (unit === "lb" || unit === "kg" || unit === "cup" || unit === "tbsp" || unit === "tsp") return Math.max(0.25, Math.round(qty * 4) / 4);
  // Whole things you can't buy half of. The epsilon hides float noise from summing.
  return Math.ceil(qty - 1e-9);
}

const YOGURT_CUP_NAME = "Greek yogurt cup (5.3 oz)";
const STAPLE_NAME = /\b(salt|pepper|garlic powder|cinnamon|turmeric|curry powder|seasoning|spice|spices)\b/i;
const SMALL_STAPLE = /\b(seasoning|honey|olive oil|oil)\b/i;

/** Store-friendly label: name on the left, quantity on the right. Package cups stay a count. */
export function tidyGroceryItem(item: GroceryItem): GroceryItem {
  if (item.name !== YOGURT_CUP_NAME) return item;
  return { ...item, name: "Greek yogurt (5.3 oz)", unit: "count" };
}

/** 8 tbsp or more reads more clearly as cups, rounded to the nearest ¼ cup. */
export function tbspToCups(item: GroceryItem): GroceryItem {
  if (item.unit !== "tbsp" || item.qty < 8) return item;
  const cups = Math.max(0.25, Math.round((item.qty / 16) * 4 + 1e-9) / 4);
  return {
    ...item,
    qty: cups,
    unit: "cup",
    key: `${item.name.trim().toLowerCase()}|cup`,
  };
}

export function isPantryStaple(item: GroceryItem): boolean {
  if (STAPLE_NAME.test(item.name)) return true;
  return item.unit === "tsp" && item.qty <= 1 && SMALL_STAPLE.test(item.name);
}

export function splitPantryStaples(items: readonly GroceryItem[]): { mains: GroceryItem[]; staples: GroceryItem[] } {
  const staples = items.filter(isPantryStaple);
  const mains = items.filter((item) => !isPantryStaple(item));
  return { mains, staples };
}

/** Units that measure the same thing, each with its size. */
const FAMILIES: Record<string, number>[] = [
  { tsp: 1, tbsp: 3, cup: 48 },
  { g: 1, oz: 28.35, lb: 453.6, kg: 1000 },
];

/** "Eggs" and "egg", or "Tomatoes" and "tomato", are the same thing to buy. */
export function sameName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ").replace(/ies$/, "y").replace(/(o)es$/, "$1").replace(/([^s])s$/, "$1");
}

/**
 * The same ingredient in several units (cups and tablespoons, pounds and ounces) becomes one line in the largest of
 * them. A tick on any of the old lines stays.
 */
export function consolidateGroceryUnits(items: GroceryItem[]): GroceryItem[] {
  const groups = new Map<string, GroceryItem[]>();
  for (const item of items) {
    const family = FAMILIES.findIndex((f) => item.unit in f);
    const id = `${sameName(item.name)}|${family < 0 ? item.unit : family}`;
    groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  return [...groups.values()].map((group) => {
    if (group.length === 1) return group[0];
    const sizes = FAMILIES.find((f) => group[0].unit in f) ?? { [group[0].unit]: 1 };
    const main = group.reduce((a, b) => (sizes[b.unit] > sizes[a.unit] ? b : a));
    return {
      ...main,
      qty: group.reduce((sum, i) => sum + (i.qty * sizes[i.unit]) / sizes[main.unit], 0),
      cost: group.reduce((sum, i) => sum + i.cost, 0),
      mealIds: [...new Set([main, ...group].flatMap((i) => i.mealIds))],
      keys: [...new Set([main, ...group].flatMap((i) => i.keys))],
      checked: group.some((i) => i.checked),
    };
  });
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
          const aisle = storeAisle(ing.name, ing.aisle);
          items.set(key, {
            key,
            name: ing.name.trim(),
            qty: ing.qty * portion,
            unit: ing.unit,
            aisle,
            cost: 0,
            keys: [key],
            checked: !!checks[checkKey(weekIndex, key)],
            mealIds: [planned.mealId],
          });
        }
      }
    }
  }

  for (const item of items.values()) item.cost = ingredientCost(item.name, item.qty, item.unit, item.aisle);
  return consolidateGroceryUnits([...items.values()].map((item) => {
    // Eight tablespoons or more are listed as cups, and may have been ticked as cups.
    if (item.unit !== "tbsp") return item;
    const cupKey = `${item.name.trim().toLowerCase()}|cup`;
    return { ...item, keys: [...item.keys, cupKey], checked: item.checked || !!checks[checkKey(weekIndex, cupKey)] };
  }))
    .map((item) => {
      const rounded = { ...item, qty: roundQty(item.qty, item.unit) };
      return tidyGroceryItem(tbspToCups(rounded));
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}

export interface GroceryCost {
  total: number;
  perDay: number;
  days: number;
}

/** What the listed food costs. Fast-food orders are not on the list, so they are not in here either. */
export function groceryCost(items: readonly GroceryItem[], weekIndex: number): GroceryCost {
  const { from, to } = weekRange(weekIndex);
  const total = items.reduce((sum, i) => sum + i.cost, 0);
  const days = to - from + 1;
  return { total, perDay: total / days, days };
}

/** "~$68/wk · ~$9.70/day". The last week of the plan has two days, so it is not called a week. */
export function formatGroceryCost({ total, perDay, days }: GroceryCost): string {
  return `~$${Math.round(total)}${days === 7 ? "/wk" : ` for ${days} days`} · ~$${(Math.round(perDay * 10) / 10).toFixed(2)}/day`;
}

/** Plain lines, so Notes keeps the headings and Reminders makes one entry per line. Leaves out what is already ticked. */
export function groceryText(items: readonly GroceryItem[]): string {
  const left = items.some((i) => !i.checked) ? items.filter((i) => !i.checked) : items;
  const { mains, staples } = splitPantryStaples(left);
  const groups = [...AISLES.map(({ id, label }) => ({ label, items: mains.filter((i) => i.aisle === id) })), { label: "Pantry staples", items: staples }];
  return groups
    .filter((g) => g.items.length)
    .map((g) => [g.label.toUpperCase(), ...g.items.map((i) => `${i.name}, ${formatQty(i.qty, i.unit)}`)].join("\n"))
    .join("\n\n");
}

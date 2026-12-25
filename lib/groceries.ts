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

  return [...items.values()]
    .map((i) => ({ ...i, qty: roundQty(i.qty, i.unit) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}

import { targetsOn } from "@/lib/checkin";
import { cookedFor } from "@/lib/household";
import { mealFoods } from "@/lib/logic/inventory";
import { getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import type { AppState, MealSlot } from "@/lib/types";

/** All the food one meal takes, worked out beside the app's own sum. */
export function foodsOfMeal(s: AppState, i: number, slot: MealSlot): Map<string, number> {
  const day = s.plan[i];
  const t = targetsOn({ targets: s.targets!, adjustments: s.adjustments }, day.date);
  const own = { mealId: day.meals.find((m) => m.slot === slot)!.mealId, portion: dayPortions(day, t.calorieTarget, t.proteinFloorG)[slot].portion };
  const out = new Map<string, number>();
  for (const { mealId, portion } of [own, ...cookedFor(s)(day, slot)]) for (const f of mealFoods(getMeal(mealId), portion)) out.set(f.key, (out.get(f.key) ?? 0) + f.qty);
  return out;
}

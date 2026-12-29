import "@/lib/data/sampleLibrary";
import { weightSeries } from "@/lib/calc";
import { getCheckIn } from "@/lib/checkin";
import { createDemoState, createStalledDemoState } from "@/lib/demoSeed";
import { AISLES, buildGroceryList } from "@/lib/groceries";
import { generatePlan } from "@/lib/plan";
import type { DailyPlan, DietPreference, GroceryItem, MealSlot } from "@/lib/types";

export const DEMO_START = "2027-01-01";
export const DEMO_TODAY = "2027-01-07";
export const STALL_TODAY = "2027-01-16";
export const DEMO_CALORIES = 1630;
export const DEMO_STEPS = 8000;
export const DEMO_DIET: DietPreference = "everything";

export const BASE_PLAN = generatePlan({
  dietPreference: DEMO_DIET,
  mealsPerDay: 3,
  startDate: DEMO_START,
});

export const LOSING_DEMO = createDemoState(DEMO_TODAY);
export const STALLED_DEMO = createStalledDemoState(STALL_TODAY);
export const STALL_CHECK_IN = getCheckIn(
  { ...STALLED_DEMO, profile: STALLED_DEMO.profile!, targets: STALLED_DEMO.targets! },
  STALL_TODAY,
)!;

export const LOSING_SERIES = weightSeries(LOSING_DEMO.logs, LOSING_DEMO.profile!.startDate, DEMO_TODAY);
export const STALL_SERIES = weightSeries(STALLED_DEMO.logs, STALLED_DEMO.profile!.startDate, STALL_TODAY);

export function clonePlan(plan: DailyPlan[]): DailyPlan[] {
  return plan.map((day) => ({
    ...day,
    meals: day.meals.map((meal) => ({ ...meal })),
  }));
}

export function groceriesFor(plan: DailyPlan[], calorieTarget = DEMO_CALORIES): GroceryItem[] {
  return buildGroceryList(plan, 0, {}, () => calorieTarget);
}

export type GroceryChange = { key: string; name: string; kind: "added" | "removed" | "updated" };

export function groceryChanges(before: GroceryItem[], after: GroceryItem[]): GroceryChange[] {
  const prev = new Map(before.map((item) => [item.key, item]));
  const next = new Map(after.map((item) => [item.key, item]));
  const keys = new Set([...prev.keys(), ...next.keys()]);
  const changed: GroceryChange[] = [];
  for (const key of keys) {
    const a = prev.get(key);
    const b = next.get(key);
    if (!a && b) changed.push({ key, name: b.name, kind: "added" });
    else if (a && !b) changed.push({ key, name: a.name, kind: "removed" });
    else if (a && b && Math.abs(a.qty - b.qty) > 0.01) changed.push({ key, name: b.name, kind: "updated" });
  }
  return changed;
}

export function dayOf(plan: DailyPlan[], dayNumber: number) {
  return plan[dayNumber - 1];
}

export function replaceMeal(plan: DailyPlan[], dayNumber: number, slot: MealSlot, mealId: string): DailyPlan[] {
  return plan.map((day) =>
    day.dayNumber !== dayNumber
      ? day
      : {
          ...day,
          meals: day.meals.map((meal) =>
            meal.slot === slot ? { ...meal, mealId, swapCount: meal.swapCount + 1, fastFoodOrderId: undefined } : meal,
          ),
        },
  );
}

export function markEaten(plan: DailyPlan[], dayNumber: number, slot: MealSlot, eaten: boolean): DailyPlan[] {
  return plan.map((day) =>
    day.dayNumber !== dayNumber
      ? day
      : { ...day, meals: day.meals.map((meal) => (meal.slot === slot ? { ...meal, eaten } : meal)) },
  );
}

export function setBailout(plan: DailyPlan[], dayNumber: number, slot: MealSlot, orderId: string | undefined): DailyPlan[] {
  return plan.map((day) =>
    day.dayNumber !== dayNumber
      ? day
      : {
          ...day,
          meals: day.meals.map((meal) => (meal.slot === slot ? { ...meal, fastFoodOrderId: orderId } : meal)),
        },
  );
}

export { AISLES };

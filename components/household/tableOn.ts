import { tableFor, type MealTable } from "@/lib/household";
import { memberTable, type HouseholdView } from "@/lib/householdView";
import type { AppState, DailyPlan, PlannedMeal } from "@/lib/types";

/** Who eats a planned meal, for the cook and for somebody who joined. */
export function tableOn(state: AppState, view: HouseholdView | "not_ready" | null, day: DailyPlan, planned: PlannedMeal, portion: number, saved = 0): MealTable | null {
  if (planned.fastFoodOrderId || planned.batchRole === "leftover") return null;
  if (!state.sharedDinners) return tableFor(state, day, planned.slot, portion, saved);
  return view && view !== "not_ready" && planned.slot === "dinner" ? memberTable(view, day.date, planned.mealId, portion) : null;
}

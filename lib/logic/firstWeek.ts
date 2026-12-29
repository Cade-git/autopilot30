import type { DailyPlan, Targets } from "../types";
import { computeDayMacros } from "./macros";

/** On how many of these days the planned meals reach the calories and the protein. */
export function weekHits(week: readonly DailyPlan[], targets: Pick<Targets, "calorieTarget" | "proteinFloorG">): { days: number; calories: number; protein: number } {
  const totals = week.map((day) => computeDayMacros(day, targets.calorieTarget));
  return {
    days: week.length,
    calories: totals.filter((t) => Math.round(t.calories) >= targets.calorieTarget).length,
    protein: totals.filter((t) => Math.round(t.proteinG) >= targets.proteinFloorG).length,
  };
}

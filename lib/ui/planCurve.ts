import { toDisplayWeight, weightUnit } from "@/lib/units";
import type { UnitSystem } from "@/lib/types";

/** Geometry for the 30-day plan curve. Weights and pace use the same units. Positive pace means loss. */
export const PLAN_DAYS = 30;

export const CURVE_CAPTION = "Estimate based on your plan's pace, not a promise. Results vary.";

/** Whole units, unless `keepDecimal` and the stored display weight is not a whole number. */
export function formatCurveWeight(kg: number, units: UnitSystem, keepDecimal = false): string {
  const value = toDisplayWeight(kg, units);
  const rounded = Number(value.toFixed(1));
  const text = keepDecimal && Math.abs(rounded - Math.round(rounded)) >= 0.05 ? rounded.toFixed(1) : String(Math.round(value));
  return `${text} ${weightUnit(units)}`;
}

export function curveIsMaintain(start: number, goal: number, weeklyPace: number): boolean {
  return Math.abs(start - goal) < 0.05 || weeklyPace === 0;
}

export function curveHeaderRight(startKg: number, estimateKg: number, units: UnitSystem, maintain: boolean): string {
  if (maintain) return `Stay around ${formatCurveWeight(startKg, units)}`;
  return `${formatCurveWeight(startKg, units)} → ~${formatCurveWeight(estimateKg, units)} (estimate)`;
}

export function curveGoalLabel(goalKg: number, units: UnitSystem): string {
  return `Goal ${formatCurveWeight(goalKg, units, true)}`;
}

export function thirtyDayChange(weeklyPace: number): number {
  return weeklyPace * (PLAN_DAYS / 7);
}

/** Share of the way from start to goal that 30 days of the plan covers. */
export function dropFraction(start: number, goal: number, weeklyPace: number): number {
  const span = start - goal;
  if (span === 0) return 0;
  return Math.min(1, thirtyDayChange(weeklyPace) / span);
}

/** Estimated weight after the 30-day plan. Never past the goal, and never the wrong side of the start. */
export function thirtyDayEstimate(start: number, goal: number, weeklyPace: number): number {
  const raw = start - thirtyDayChange(weeklyPace);
  if (goal < start) return Math.max(goal, Math.min(start, raw));
  if (goal > start) return Math.min(goal, Math.max(start, raw));
  return start;
}

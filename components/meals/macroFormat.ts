import type { MacroTotals } from "@/lib/logic";

/** Display helpers always round: macro math helpers return unrounded serving totals. */
export function roundMacro(value: number): number {
  return Math.round(value);
}

export function formatKcal(value: number): string {
  return `${roundMacro(value).toLocaleString("en-US")} kcal`;
}

export function formatGrams(value: number): string {
  return `${roundMacro(value)}g`;
}

/** Compact eaten summary for the collapsed Today totals pill. */
export function formatEatenSummary(eaten: MacroTotals): string {
  return `${formatKcal(eaten.calories)} · ${roundMacro(eaten.proteinG)}g protein`;
}

/** Compact full-macro line for a meal's recipe dropdown. */
export function formatMealMacroLine(macros: MacroTotals): string {
  return `${roundMacro(macros.proteinG)}g P · ${roundMacro(macros.carbs)}g C · ${roundMacro(macros.fat)}g F · ${roundMacro(macros.fiber)}g fiber`;
}

export function formatMacroPair(eaten: number, planned: number, unit: string): string {
  return `${roundMacro(eaten).toLocaleString("en-US")} / ${roundMacro(planned).toLocaleString("en-US")} ${unit}`;
}

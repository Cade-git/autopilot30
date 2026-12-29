import type { UnitSystem } from "./types";

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const inToCm = (inches: number) => inches * CM_PER_IN;
export const cmToIn = (cm: number) => cm / CM_PER_IN;

export const weightUnit = (u: UnitSystem) => (u === "imperial" ? "lb" : "kg");
export const toDisplayWeight = (kg: number, u: UnitSystem) => (u === "imperial" ? kgToLb(kg) : kg);
export const fromDisplayWeight = (v: number, u: UnitSystem) => (u === "imperial" ? lbToKg(v) : v);

export function formatWeight(kg: number, u: UnitSystem): string {
  return `${toDisplayWeight(kg, u).toFixed(1)} ${weightUnit(u)}`;
}

/** Signed change, e.g. "−1.1 lb". */
export function formatWeightChange(kg: number, u: UnitSystem): string {
  const v = Number(toDisplayWeight(kg, u).toFixed(1));
  const sign = v < 0 ? "−" : v > 0 ? "+" : "";
  return `${sign}${Math.abs(v).toFixed(1)} ${weightUnit(u)}`;
}

const FRACTIONS: [number, string][] = [
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [0.75, "¾"],
];

/** 1.5 cup → "1½ cups"; counts have no unit word. */
/** Written the same for one and for many. */
const INVARIANT = new Set(["oz", "tbsp", "tsp", "fl oz", "g", "kg", "ml", "lb"]);

export function formatQty(qty: number, unit: string): string {
  if (unit === "to taste") return unit;
  const whole = Math.floor(qty + 1e-6);
  const frac = FRACTIONS.find(([f]) => Math.abs(qty - whole - f) < 0.02);
  const n = frac ? `${whole || ""}${frac[1]}` : String(Number(qty.toFixed(2)));
  if (unit === "count") return n;
  if (INVARIANT.has(unit) || qty <= 1) return `${n} ${unit}`;
  return `${n} ${unit}${/(?:ch|sh)$/.test(unit) ? "es" : "s"}`;
}

/** Accepts "178.6" or "178,6"; anything else is null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  return /^\d+(\.\d*)?$/.test(t) ? Number(t) : null;
}

/** Plausible body-weight range, used by the quiz and the weigh-in card. */
export const isPlausibleWeightKg = (kg: number) => kg >= 35 && kg <= 320;

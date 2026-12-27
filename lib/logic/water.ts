/** Optional water tracking. Intake never affects streak or day completion. */

import { addDays } from "../dates";
import { kgToLb } from "../units";
import type { DailyLog } from "../types";

export const OZ_PER_CUP = 8;
export const WATER_TARGET_MIN_OZ = 64;
export const WATER_TARGET_MAX_OZ = 120;
export const DEFAULT_WATER_TARGET_OZ = 64;
export const LEGACY_BOTTLE_OZ = 16;
export const WATER_OZ_MAX = 400;
export const WATER_ADDS_MAX = 40;

export type WaterUnit = "oz" | "cups";

export const WATER_UNITS: readonly WaterUnit[] = ["oz", "cups"];

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function isWaterUnit(v: unknown): v is WaterUnit {
  return v === "oz" || v === "cups";
}

export function normalizeWaterUnit(v: unknown): WaterUnit {
  return isWaterUnit(v) ? v : "oz";
}

export function clampWaterOz(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return clamp(Math.round(n), 0, WATER_OZ_MAX);
}

export function clampWaterTargetOz(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_WATER_TARGET_OZ;
  return clamp(Math.round(n), WATER_TARGET_MIN_OZ, WATER_TARGET_MAX_OZ);
}

/** Round a clamped ounce target to the nearest 8 oz so cups stay whole. */
export function roundWaterTargetOz(oz: number): number {
  const clamped = clampWaterTargetOz(oz);
  const rounded = Math.round(clamped / OZ_PER_CUP) * OZ_PER_CUP;
  return clamp(rounded, WATER_TARGET_MIN_OZ, WATER_TARGET_MAX_OZ);
}

/**
 * Suggest a daily target from body weight: about 0.5 oz per lb, clamped 64–120 oz.
 * Missing or invalid weight falls back to 64 oz (8 cups).
 */
export function suggestWaterTargetOz(weightLb: number | null | undefined): number {
  if (weightLb == null || !Number.isFinite(weightLb) || weightLb <= 0) return DEFAULT_WATER_TARGET_OZ;
  return roundWaterTargetOz(Math.round(weightLb * 0.5));
}

export function suggestWaterTargetFromKg(weightKg: number | null | undefined): number {
  if (weightKg == null || !Number.isFinite(weightKg) || weightKg <= 0) return DEFAULT_WATER_TARGET_OZ;
  return suggestWaterTargetOz(kgToLb(weightKg));
}

export function ozToCups(oz: number): number {
  return clampWaterOz(oz) / OZ_PER_CUP;
}

export function cupsToOz(cups: number): number {
  const n = typeof cups === "number" ? cups : Number(cups);
  if (!Number.isFinite(n)) return 0;
  return clampWaterOz(n * OZ_PER_CUP);
}

export function bottlesToOz(bottles: number): number {
  const n = typeof bottles === "number" ? bottles : Number(bottles);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return clampWaterOz(Math.round(n) * LEGACY_BOTTLE_OZ);
}

export function ozToBottles(oz: number): number {
  return clamp(Math.round(clampWaterOz(oz) / LEGACY_BOTTLE_OZ), 0, 4);
}

/**
 * Read a day's intake in ounces.
 * Prefers `waterOz`. Older logs stored bottles (0–4). Values 5–16 are treated as cups;
 * larger values are treated as ounces already.
 */
export function waterOzFromLog(log: Pick<DailyLog, "water" | "waterOz"> | undefined): number {
  if (!log) return 0;
  const bottles = log.water;
  const hasBottles = typeof bottles === "number" && Number.isFinite(bottles);
  if (typeof log.waterOz === "number" && Number.isFinite(log.waterOz)) {
    // A later bottle-only write (older clients / tests) wins when it disagrees with ounces.
    if (hasBottles && bottles >= 0 && bottles <= 4 && ozToBottles(log.waterOz) !== Math.round(bottles)) {
      return bottlesToOz(bottles);
    }
    return clampWaterOz(log.waterOz);
  }
  if (!hasBottles || bottles <= 0) return 0;
  if (bottles <= 4) return bottlesToOz(bottles);
  if (bottles <= 16) return cupsToOz(bottles);
  return clampWaterOz(bottles);
}

export function normalizeWaterAdds(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((n) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= WATER_OZ_MAX)
    .slice(-WATER_ADDS_MAX) as number[];
}

export function isWaterAdds(v: unknown): boolean {
  return Array.isArray(v) && v.length <= WATER_ADDS_MAX && v.every((n) => Number.isInteger(n) && n > 0 && n <= WATER_OZ_MAX);
}

export function waterPresets(unit: WaterUnit): { amountOz: number; label: string; hint: string }[] {
  if (unit === "cups") {
    return [
      { amountOz: 8, label: "+1 cup", hint: "glass" },
      { amountOz: 16, label: "+2 cups", hint: "bottle" },
      { amountOz: 24, label: "+3 cups", hint: "tumbler" },
    ];
  }
  return [
    { amountOz: 8, label: "+8 oz", hint: "glass" },
    { amountOz: 16, label: "+16 oz", hint: "bottle" },
    { amountOz: 24, label: "+24 oz", hint: "tumbler" },
  ];
}

export function formatWaterAmount(oz: number, unit: WaterUnit): string {
  const safe = clampWaterOz(oz);
  if (unit === "cups") {
    const cups = safe / OZ_PER_CUP;
    const text = Number.isInteger(cups) ? String(cups) : cups.toFixed(1).replace(/\.0$/, "");
    return `${text} ${cups === 1 ? "cup" : "cups"}`;
  }
  return `${safe} oz`;
}

export function addWaterIntake(currentOz: number, adds: readonly number[], amountOz: number): { waterOz: number; waterAdds: number[]; water: number } {
  const add = clamp(Math.round(amountOz), 1, WATER_OZ_MAX);
  const waterOz = clampWaterOz(currentOz + add);
  const waterAdds = normalizeWaterAdds([...adds, add]);
  return { waterOz, waterAdds, water: ozToBottles(waterOz) };
}

/** Step back the last recorded addition. Legacy totals without a stack drop by 8 oz. */
export function undoWaterIntake(currentOz: number, adds: readonly number[]): { waterOz: number; waterAdds: number[]; water: number } {
  const total = clampWaterOz(currentOz);
  if (total <= 0) return { waterOz: 0, waterAdds: [], water: 0 };
  const stack = normalizeWaterAdds(adds);
  if (stack.length) {
    const last = stack[stack.length - 1];
    const waterOz = clampWaterOz(total - last);
    return { waterOz, waterAdds: stack.slice(0, -1), water: ozToBottles(waterOz) };
  }
  const waterOz = clampWaterOz(total - OZ_PER_CUP);
  return { waterOz, waterAdds: [], water: ozToBottles(waterOz) };
}

export function resolveWaterTargetOz(customOz: number | null | undefined, weightKg: number | null | undefined): number {
  if (customOz != null && Number.isFinite(customOz)) return roundWaterTargetOz(customOz);
  return suggestWaterTargetFromKg(weightKg);
}

export interface HydrationDay {
  date: string;
  oz: number;
  met: boolean;
}

export interface HydrationSummary {
  days: HydrationDay[];
  daysMet: number;
  streak: number;
  averageOz: number;
  todayOz: number;
  freshStart: boolean;
}

type Logs = Record<string, DailyLog>;

/** Last 7 calendar days ending `today`. Missing days count as 0 oz, never as a failure state. */
export function hydrationSummary(logs: Logs, today: string, targetOz: number): HydrationSummary {
  const target = clampWaterTargetOz(targetOz);
  const days: HydrationDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    const oz = waterOzFromLog(logs[date]);
    days.push({ date, oz, met: oz >= target });
  }
  const logged = days.filter((d) => d.oz > 0);
  const daysMet = days.filter((d) => d.met).length;
  const averageOz = logged.length ? Math.round(logged.reduce((sum, d) => sum + d.oz, 0) / logged.length) : 0;

  let streak = 0;
  let date = today;
  const todayOz = waterOzFromLog(logs[today]);
  if (todayOz < target) date = addDays(today, -1);
  for (let i = 0; i < 60; i++) {
    if (waterOzFromLog(logs[date]) < target) break;
    streak++;
    date = addDays(date, -1);
  }

  return {
    days,
    daysMet,
    streak,
    averageOz,
    todayOz,
    freshStart: logged.length === 0,
  };
}

export function latestWeightKg(logs: Logs, fallbackKg: number | undefined, today: string): number | undefined {
  const dates = Object.keys(logs).filter((d) => d <= today && logs[d]?.weightKg !== undefined).sort();
  const last = dates.at(-1);
  return last ? logs[last].weightKg : fallbackKg;
}

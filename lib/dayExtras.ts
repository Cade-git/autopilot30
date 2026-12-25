/** Optional daily extras. Kept out of the plan log so they never affect streak or completion. */

export const WATER_TARGET = 4;
const EXTRAS_KEY = "autopilot30:extras:v1";

export interface DayExtras {
  water: number;
  workout: boolean;
}

const EMPTY: DayExtras = { water: 0, workout: false };

function clampWater(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(WATER_TARGET, Math.max(0, Math.round(n)));
}

function readAll(): Record<string, DayExtras> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(EXTRAS_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, DayExtras>;
  } catch {
    return {};
  }
}

export function readDayExtras(date: string): DayExtras {
  const row = readAll()[date];
  if (!row || typeof row !== "object") return EMPTY;
  return { water: clampWater(row.water), workout: row.workout === true };
}

export function writeDayExtras(date: string, extras: DayExtras): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAll();
    all[date] = { water: clampWater(extras.water), workout: extras.workout === true };
    window.localStorage.setItem(EXTRAS_KEY, JSON.stringify(all));
  } catch {
    // Private mode or blocked storage: the tap still updates the screen for this visit.
  }
}

/** Tap cycles 0 → 1 → 2 → 3 → 4 → 0. */
export function nextWater(current: number): number {
  const n = clampWater(current);
  return n >= WATER_TARGET ? 0 : n + 1;
}

export function prevWater(current: number): number {
  return Math.max(0, clampWater(current) - 1);
}

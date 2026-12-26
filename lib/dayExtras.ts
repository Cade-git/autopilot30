/** Optional daily extras. They never affect streak or completion. */

export const WATER_TARGET = 4;

function clampWater(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(WATER_TARGET, Math.max(0, Math.round(n)));
}

/** Tap cycles 0 → 1 → 2 → 3 → 4 → 0. */
export function nextWater(current: number): number {
  const n = clampWater(current);
  return n >= WATER_TARGET ? 0 : n + 1;
}

export function prevWater(current: number): number {
  return Math.max(0, clampWater(current) - 1);
}

"use client";

import { waterOzFromLog } from "@/lib/logic/water";
import { useApp } from "@/lib/store";

/** The day's optional extras. They are part of the day's log, so they follow the account to every device. */
export function useDayExtras(date: string) {
  const { state, addWater, undoWater, setWorkout } = useApp();
  const log = state?.logs[date];
  const extras = { water: log?.water ?? 0, waterOz: waterOzFromLog(log), workout: log?.workout ?? false };
  return {
    extras,
    addWater: (amountOz: number) => addWater(date, amountOz),
    undoWater: () => undoWater(date),
    toggleWorkout: () => setWorkout(date, !extras.workout),
  };
}

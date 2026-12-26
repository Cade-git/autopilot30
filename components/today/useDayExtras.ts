"use client";

import { nextWater, prevWater } from "@/lib/dayExtras";
import { useApp } from "@/lib/store";

/** The day's optional extras. They are part of the day's log, so they follow the account to every device. */
export function useDayExtras(date: string) {
  const { state, setWater, setWorkout } = useApp();
  const log = state?.logs[date];
  const extras = { water: log?.water ?? 0, workout: log?.workout ?? false };
  return {
    extras,
    addWater: () => setWater(date, nextWater(extras.water)),
    removeWater: () => setWater(date, prevWater(extras.water)),
    toggleWorkout: () => setWorkout(date, !extras.workout),
  };
}

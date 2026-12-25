"use client";

import { useCallback, useEffect, useState } from "react";
import { nextWater, prevWater, readDayExtras, writeDayExtras, type DayExtras } from "@/lib/dayExtras";

const EMPTY: DayExtras = { water: 0, workout: false };

/** Per-day optional extras. Reloads when the viewed date changes. */
export function useDayExtras(date: string) {
  const [extras, setExtras] = useState<DayExtras>(EMPTY);

  useEffect(() => {
    setExtras(readDayExtras(date));
  }, [date]);

  const save = useCallback(
    (fn: (prev: DayExtras) => DayExtras) => {
      setExtras((prev) => {
        const next = fn(prev);
        writeDayExtras(date, next);
        return next;
      });
    },
    [date],
  );

  return {
    extras,
    addWater: () => save((prev) => ({ ...prev, water: nextWater(prev.water) })),
    removeWater: () => save((prev) => ({ ...prev, water: prevWater(prev.water) })),
    toggleWorkout: () => save((prev) => ({ ...prev, workout: !prev.workout })),
  };
}

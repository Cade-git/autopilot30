"use client";

import { useLayoutEffect, useState } from "react";
import { toDateKey } from "@/lib/dates";

/** Away for this long is a new look at the day. Shorter, and the meal they were on is still the one they want. */
const AWAY_MS = 30 * 60_000;

const read = (now: Date) => ({ date: toDateKey(now), hour: now.getHours() });

/**
 * When Today last looked at the clock. It counts as away from the moment it is made: the tab pager draws the next Today
 * out of sight as soon as this one is left, and that one may not be looked at until the evening.
 */
export function mealClock(now: () => Date = () => new Date()) {
  const made = now();
  let at = read(made);
  let left: number | null = made.getTime();
  return {
    at: () => at,
    leave() { left ??= now().getTime(); },
    /** The same reading as before, or a new one after some time away. */
    back() {
      if (left !== null && now().getTime() - left >= AWAY_MS) at = read(now());
      left = null;
      return at;
    },
  };
}

/**
 * The hour Today chooses its meal by. It is read when the screen opens and again after some time away, never while
 * somebody is looking, so the card does not change under their eyes or put away a recipe they are cooking from.
 * Null when `today` is not the phone's own date: just after midnight, or in a filming session.
 */
export function useMealHour(today: string): number | null {
  const [clock] = useState(() => mealClock());
  const [at, setAt] = useState(() => clock.at());
  // Before anything is painted, so the meal of this morning is not seen first.
  useLayoutEffect(() => {
    const onChange = () => (document.visibilityState === "hidden" ? clock.leave() : setAt(clock.back()));
    // Another tab of the app in front counts as away too: this runs again when Today is shown again.
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      clock.leave();
    };
  }, [clock]);
  return at.date === today ? at.hour : null;
}

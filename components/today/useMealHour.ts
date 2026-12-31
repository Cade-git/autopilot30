"use client";

import { useEffect, useRef, useState } from "react";
import { toDateKey } from "@/lib/dates";

/** Away for this long is a new look at the day. Shorter, and the meal they were on is still the one they want. */
const AWAY_MS = 30 * 60_000;

/**
 * The hour Today chooses its meal by. It is read when the screen opens and again after some time away, never while
 * somebody is looking, so the card does not change under their eyes or put away a recipe they are cooking from.
 * Null when `today` is not the phone's own date: just after midnight, or in a filming session.
 */
export function useMealHour(today: string): number | null {
  const [at, setAt] = useState(() => read());
  const left = useRef<number | null>(null);
  useEffect(() => {
    const leave = () => { left.current ??= Date.now(); };
    const back = () => {
      if (left.current !== null && Date.now() - left.current >= AWAY_MS) setAt(read());
      left.current = null;
    };
    const onChange = () => (document.visibilityState === "hidden" ? leave() : back());
    // Another tab of the app in front counts as away too: this runs again when Today is shown again.
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      leave();
    };
  }, []);
  return at.date === today ? at.hour : null;
}

const read = () => {
  const now = new Date();
  return { date: toDateKey(now), hour: now.getHours() };
};

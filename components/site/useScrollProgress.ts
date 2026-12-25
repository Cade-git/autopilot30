"use client";

import { useEffect } from "react";
import type { RefObject } from "react";

/**
 * Writes --p (0 to 1) on the element as the page scrolls through it; CSS does the rest,
 * so nothing re-renders. "pinned" runs while a tall section's sticky child is held.
 * "passing" runs from the element entering the screen to it reaching the middle.
 */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, mode: "pinned" | "passing") {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", mode === "pinned" ? "0" : "1");
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const raw = mode === "pinned" ? -top / Math.max(1, height - vh) : (vh - top) / (vh / 2 + height / 2);
      el.style.setProperty("--p", Math.min(1, Math.max(0, raw)).toFixed(4));
    };
    const queue = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [ref, mode]);
}

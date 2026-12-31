"use client";

import { useSyncExternalStore } from "react";

/** The width from which the list is drawn in two columns (Tailwind's lg). */
const QUERY = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/**
 * True where the list has two columns. What comes after the aisles is then drawn at the end of the left column, and on
 * a phone after the whole list: one place in the page either way, so reading order and tab order match what is seen.
 */
export const useTwoColumns = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);

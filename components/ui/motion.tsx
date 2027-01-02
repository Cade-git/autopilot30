"use client";

import { LazyMotion } from "motion/react";
// By name: all of them together would bring the drag-to-reorder lists too.
import { button, circle, dialog, div, h1, li, p, path, section, span } from "motion/react-m";
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";

/**
 * The app's way in to the animation library. Import from here, never from "motion/react": its `motion.div` brings the
 * whole engine into the first download of every page, and nothing moves while a page is still arriving.
 *
 * `motion.div` here is the light one. The engine follows as soon as the browser is free, or at the first touch. Until
 * then `useReducedMotion` says yes, so everything appears where it belongs, without moving and never invisible. Use
 * these for how something arrives or leaves. What it says while it is there (a bar's length, a tick) is plain CSS:
 * without the engine a change of `animate` draws nothing.
 */
export const motion = { button, circle, dialog, div, h1, li, p, path, section, span };
export { AnimatePresence, LayoutGroup, useIsPresent } from "motion/react";

type Engine = typeof import("./motionEngine");

let arrived: Engine | null = null;
let loading: Promise<Engine["default"]> | null = null;
const listeners = new Set<() => void>();

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Free time, or the first touch, whichever comes first. */
const freeMoment = () => new Promise<void>((resolve) => {
  const go = () => {
    removeEventListener("pointerdown", go, true);
    resolve();
  };
  addEventListener("pointerdown", go, true);
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 1500 });
  else setTimeout(go, 300);
});

async function fetchEngine(): Promise<Engine["default"]> {
  await freeMoment();
  // Without a connection the app works, only without movement, until it is back.
  for (let wait = 2000; ; wait = Math.min(wait * 2, 60_000)) {
    try {
      arrived = await import("./motionEngine");
      listeners.forEach((tell) => tell());
      return arrived.default;
    } catch {
      await pause(wait);
    }
  }
}

const engine = () => (loading ??= fetchEngine());

/** The engine, once it is here. For the few things that move without a `motion.*` element. */
export const motionEngine = () => arrived;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={engine}>{children}</LazyMotion>;
}

const QUERY = "(prefers-reduced-motion: reduce)";

/** What the person asked for, whether or not the engine is here. For decisions that aren't about an animation. */
export function usePrefersReducedMotion(): boolean {
  const subscribe = useCallback((tell: () => void) => {
    const query = matchMedia(QUERY);
    query.addEventListener("change", tell);
    return () => query.removeEventListener("change", tell);
  }, []);
  return useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
}

const subscribeReady = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** True when nothing should move: the person asked for that, or the engine isn't here yet. */
export function useReducedMotion(): boolean {
  const here = useSyncExternalStore(subscribeReady, () => arrived !== null, () => false);
  return usePrefersReducedMotion() || !here;
}

/** The same, as it was when this appeared: for something that plays once, and must not start over when the engine arrives. */
export function useReducedMotionAtStart(): boolean {
  const [first] = useState(useReducedMotion());
  return first;
}

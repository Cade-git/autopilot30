"use client";

import { useEffect } from "react";

/** The screen may go dark again this long after the last touch. */
export const AWAKE_MS = 30 * 60_000;

/** How many parts of the app want the screen on: an open recipe, a list being shopped. */
let wanted = 0;
let lock: WakeLockSentinel | null = null;
let asking = false;
let timer = 0;

function letGo(): void {
  const held = lock;
  lock = null;
  void held?.release().catch(() => {});
}

async function hold(): Promise<void> {
  if (lock || asking || !wanted || !timer || document.visibilityState !== "visible" || !navigator.wakeLock) return;
  asking = true;
  try {
    const got = await navigator.wakeLock.request("screen");
    // The browser lets go by itself when the app is put away.
    got.addEventListener("release", () => { if (lock === got) lock = null; });
    lock = got;
  } catch {
    // Low battery, or not allowed: the phone keeps its own habits.
  } finally {
    asking = false;
  }
  if (!wanted || !timer) letGo();
}

function touched(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    letGo();
  }, AWAKE_MS);
  void hold();
}

const shown = () => { if (document.visibilityState === "visible") touched(); };
const EVENTS = ["pointerdown", "scroll"] as const;

/** Keeps the screen on until the returned function is called, or until nobody has touched it for a while. */
export function keepAwake(): () => void {
  if (wanted++ === 0) {
    for (const event of EVENTS) window.addEventListener(event, touched, { passive: true, capture: true });
    document.addEventListener("visibilitychange", shown);
  }
  touched();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--wanted) return;
    for (const event of EVENTS) window.removeEventListener(event, touched, { capture: true });
    document.removeEventListener("visibilitychange", shown);
    window.clearTimeout(timer);
    timer = 0;
    letGo();
  };
}

/** For hands that are busy: no dark screen in the middle of a recipe or a shop. Does nothing where phones cannot. */
export function useAwake(on: boolean): void {
  useEffect(() => (on ? keepAwake() : undefined), [on]);
}

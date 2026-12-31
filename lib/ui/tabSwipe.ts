/** The four tab screens, in the order of the tab bar. */
export const TAB_PATHS = ["/today", "/meals", "/groceries", "/progress"] as const;
export type TabPath = (typeof TAB_PATHS)[number];

export const isTabPath = (path: string | null | undefined): path is TabPath => (TAB_PATHS as readonly string[]).includes(path ?? "");

/** The tab a swipe leads to. Swiping left (a negative move) goes to the next tab. Null at either end. */
export function neighbourTab(from: TabPath, dx: number): TabPath | null {
  if (!dx) return null;
  return TAB_PATHS[TAB_PATHS.indexOf(from) + (dx < 0 ? 1 : -1)] ?? null;
}

/** The outer strip of the screen belongs to the phone: iOS goes back from there. */
export const EDGE = 24;
/** A finger has to travel this far before its direction is read. */
export const LOCK_AFTER = 10;
/** How much flatter than 45 degrees a move must be to count as sideways. A thumb's arc while scrolling must not. */
export const FLATNESS = 1.5;
/** Past this share of the width, letting go finishes the switch. */
export const COMMIT_SHARE = 0.35;
/** Or at this speed in px per ms, once past COMMIT_MIN px. */
export const COMMIT_SPEED = 0.45;
export const COMMIT_MIN = 28;
/** How far the screen follows a pull that leads nowhere, at Today's left and Progress's right. */
export const RUBBER = 0.22;

/**
 * Whether a touch that starts here may become a swipe between tabs.
 * `blocked` is true when it starts on something that has its own sideways or drag gesture.
 */
export function swipeMayStart(x: number, width: number, blocked: boolean): boolean {
  return !blocked && width < 1024 && x >= EDGE && x <= width - EDGE;
}

/** Once the finger has moved far enough: "swipe" for a sideways move, "scroll" for anything else, null to keep waiting. */
export function readDirection(dx: number, dy: number): "swipe" | "scroll" | null {
  if (Math.abs(dx) < LOCK_AFTER && Math.abs(dy) < LOCK_AFTER) return null;
  return Math.abs(dx) > Math.abs(dy) * FLATNESS ? "swipe" : "scroll";
}

/** Where the screen sits for a move of dx: with the finger when a tab lies that way, held back when none does. */
export function followOffset(dx: number, hasNeighbour: boolean): number {
  return hasNeighbour ? dx : dx * RUBBER;
}

/** Whether letting go finishes the switch. `speed` is px per ms, signed like dx. A flick back the other way cancels. */
export function swipeCommits(dx: number, speed: number, width: number): boolean {
  if (!dx || !width) return false;
  const towards = Math.sign(dx);
  if (speed * towards < -COMMIT_SPEED / 2) return false;
  return Math.abs(dx) > width * COMMIT_SHARE || (Math.abs(dx) > COMMIT_MIN && speed * towards > COMMIT_SPEED);
}

/** A finger resting this long before it lifts was placed, not flicked. */
export const STILL_MS = 90;

/**
 * How fast the finger was moving when it lifted, in px per ms, signed like the move.
 * Zero when it had stopped first, however fast it was moving earlier.
 */
export function liftSpeed(x: number, prevX: number, at: number, prevAt: number, liftedAt: number): number {
  if (liftedAt - at > STILL_MS || at <= prevAt) return 0;
  return (x - prevX) / (at - prevAt);
}

/**
 * What a touch started on that keeps it from becoming a tab swipe: a sideways scroller, a field, a slider,
 * a chart, an open sheet, or anything marked data-no-swipe.
 */
export const SWIPE_BLOCKERS = "[data-no-swipe], .pill-track, input, textarea, select, [contenteditable], [role=slider], dialog, .recharts-wrapper, [draggable=true]";

/** Tabs that open where you left them. Today always opens on today, at the top. */
export const remembersPlace = (tab: TabPath) => tab !== "/today";

// --- The tab that is showing, ahead of the address ---------------------------------------------------------------
// A tap or a finished swipe shows the tab at once; the address catches up a moment later.

function signal() {
  let value: TabPath | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(tab: TabPath | null) {
      if (value === tab) return;
      value = tab;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** The tab that is showing while the address has not caught up yet. */
export const tabAhead = signal();
/** The tab a swipe is settling towards, so the tab bar can move with it. */
export const tabHeading = signal();

/** The tab to show: the one asked for a moment ago, or the one the address names. */
export function shownTab(pathname: string | null, aheadOfAddress: TabPath | null): TabPath | null {
  if (!isTabPath(pathname)) return null;
  return aheadOfAddress ?? pathname;
}

import { useEffect } from "react";

/** Room the quiz's sticky button takes at the bottom of a phone screen, with a little air above it. */
export const QUIZ_FOOT_ROOM = 104;

/**
 * How far the page has to move down for a block that has just appeared to clear the sticky button.
 * 0 when it already shows, and never so far that the block's own top leaves the screen.
 */
export function scrollToShow(top: number, bottom: number, viewportHeight: number, footRoom = QUIZ_FOOT_ROOM): number {
  const hidden = bottom - (viewportHeight - footRoom);
  if (hidden <= 0) return 0;
  return Math.max(0, Math.round(Math.min(hidden, top - 16)));
}

/** The room a sticky button strip really takes right now: its own height and a little air, or the usual room if it cannot be measured. */
export function footRoomOf(footHeight: number | null | undefined): number {
  return footHeight && footHeight > 0 ? Math.round(footHeight) + 12 : QUIZ_FOOT_ROOM;
}

/**
 * The food list is long. On a short phone it starts closed, so the row that opens it and the button that
 * finishes the quiz share one screen. Everywhere else it starts open, as before.
 */
export function foodsStartOpen(viewport: { width: number; height: number } | null): boolean {
  if (!viewport) return true;
  return !(viewport.height <= 600 && viewport.width < 640);
}

/** Where a notice sits on a screen whose main button rides the bottom: above that button, never on it. */
export const TOAST_ABOVE_FOOT = "calc(104px + env(safe-area-inset-bottom, 0px))";

/**
 * These screens have no tab bar, and on a wide screen a notice would otherwise land on the main button.
 * While one of them is up, notices sit above the button. The usual place comes back when it goes.
 */
export function useToastAboveFoot() {
  useEffect(() => {
    const root = document.documentElement;
    screensUp += 1;
    root.style.setProperty("--toast-lane", TOAST_ABOVE_FOOT);
    return () => {
      // Going from one of these screens straight to another must not put notices back on the button.
      screensUp -= 1;
      if (screensUp <= 0) root.style.removeProperty("--toast-lane");
    };
  }, []);
}
let screensUp = 0;

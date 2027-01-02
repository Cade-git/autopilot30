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

/** Where a block sits inside what scrolls it: the page on a phone, the card's own pane where the card holds one height. */
export interface ScrollBox {
  /** The block's top and bottom, measured from the top of what scrolls. */
  top: number;
  bottom: number;
  /** How tall the scrolling area is. */
  height: number;
  /** What the sticky button (or the pane's own fade) covers at the bottom. */
  footRoom: number;
}

/** Room kept clear at the bottom of the card's own pane: the button strip's fade reaches this far into it. */
export const PANE_FOOT_ROOM = 20;

/**
 * Moves the page, or the card's pane, just far enough to show a block that an answer has just called for.
 * Does nothing when it already shows. No animation with reduced motion.
 */
export function bringIntoView(node: HTMLElement | null, reduce: boolean) {
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const pane = node.closest<HTMLElement>("[data-quiz-pane]");
  const scrolls = !!pane && getComputedStyle(pane).overflowY === "auto";
  const frame = scrolls ? pane.getBoundingClientRect() : null;
  const foot = document.querySelector("[data-quiz-foot]")?.getBoundingClientRect().height;
  const box: ScrollBox = frame
    ? { top: rect.top - frame.top, bottom: rect.bottom - frame.top, height: frame.height, footRoom: PANE_FOOT_ROOM }
    : { top: rect.top, bottom: rect.bottom, height: window.innerHeight, footRoom: footRoomOf(foot) };
  const by = scrollToShow(box.top, box.bottom, box.height, box.footRoom);
  if (by > 0) (scrolls ? pane : window).scrollBy({ top: by, behavior: reduce ? "auto" : "smooth" });
}

/**
 * The last step from a tablet up, on a screen tall enough for the card: the card keeps the height of the other steps,
 * the words above the food list stay put, and only the list scrolls. On a phone these do nothing and the page scrolls.
 * The list runs on under the button strip's fade (54px of it, see QUIZ_FOOT_FILL), so it is seen to continue, and its
 * own bottom padding is more than that, so the last row clears the fade once it is scrolled to the end.
 */
export const FILL_STEP =
  "space-y-3 [@media(min-width:768px)_and_(min-height:640px)]:flex [@media(min-width:768px)_and_(min-height:640px)]:min-h-0 [@media(min-width:768px)_and_(min-height:640px)]:flex-1 [@media(min-width:768px)_and_(min-height:640px)]:flex-col";
export const FILL_LIST =
  "[@media(min-width:768px)_and_(min-height:640px)]:-mx-8 [@media(min-width:768px)_and_(min-height:640px)]:min-h-0 [@media(min-width:768px)_and_(min-height:640px)]:flex-1 [@media(min-width:768px)_and_(min-height:640px)]:overflow-y-auto [@media(min-width:768px)_and_(min-height:640px)]:overscroll-contain [@media(min-width:768px)_and_(min-height:640px)]:px-8 [@media(min-width:768px)_and_(min-height:640px)]:border-t [@media(min-width:768px)_and_(min-height:640px)]:pb-16 [@media(min-width:768px)_and_(min-height:640px)]:pt-1 [@media(min-width:768px)_and_(min-height:640px)]:[scrollbar-width:thin]";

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

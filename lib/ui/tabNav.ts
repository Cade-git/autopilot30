export const TAB_PATHS = ["/today", "/meals", "/groceries", "/progress"] as const;
export type TabPath = (typeof TAB_PATHS)[number];

export const TAB_EDGE_PX = 24;
export const TAB_LOCK_PX = 10;
export const TAB_COMMIT_RATIO = 0.22;
export const TAB_COMMIT_VELOCITY = 0.45;

export function isTabPath(pathname: string | null | undefined): pathname is TabPath {
  return TAB_PATHS.includes(pathname as TabPath);
}

export function tabIndex(pathname: string | null | undefined): number {
  return TAB_PATHS.indexOf(pathname as TabPath);
}

export function startsInEdgeZone(clientX: number, edge = TAB_EDGE_PX): boolean {
  return clientX < edge;
}

export type TabLock = "pending" | "horizontal" | "vertical";

export function lockDirection(dx: number, dy: number, threshold = TAB_LOCK_PX): TabLock {
  if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return "pending";
  return Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
}

/** Finger delta, rubber-banded when the drag would leave the first or last tab. */
export function rubberBand(dx: number, index: number, count = TAB_PATHS.length): number {
  const atStart = index <= 0 && dx > 0;
  const atEnd = index >= count - 1 && dx < 0;
  return atStart || atEnd ? dx * 0.35 : dx;
}

export function shouldCommitSwipe(dx: number, width: number, velocity: number): boolean {
  if (width <= 0) return false;
  return Math.abs(dx) >= width * TAB_COMMIT_RATIO || Math.abs(velocity) >= TAB_COMMIT_VELOCITY;
}

export function swipeTarget(index: number, dx: number, count = TAB_PATHS.length): number {
  if (dx < 0) return Math.min(count - 1, index + 1);
  if (dx > 0) return Math.max(0, index - 1);
  return index;
}

const BLOCK_SELECTOR = [
  "dialog",
  "[role='dialog']",
  "[data-no-tab-swipe]",
  "[data-keyboard-scope]",
  ".food-pref-section",
  "input",
  "textarea",
  "select",
  "[contenteditable='true']",
  ".pill-track",
  ".scroll-fade",
].join(",");

export function swipeBlocked(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  if (document.querySelector("dialog[open]")) return true;
  if (target.closest(BLOCK_SELECTOR)) return true;
  let node: Element | null = target;
  while (node && node !== document.body) {
    if (node instanceof HTMLElement) {
      const style = getComputedStyle(node);
      const overflowX = style.overflowX;
      if ((overflowX === "auto" || overflowX === "scroll") && node.scrollWidth > node.clientWidth + 2) return true;
    }
    node = node.parentElement;
  }
  return false;
}

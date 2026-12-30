"use client";

import { useEffect, useState } from "react";

/** Gap between layout and visual viewports that usually means the software keyboard is up. */
export const KEYBOARD_VIEWPORT_GAP = 150;
const FIELD_GAP = 8;
export const KEYBOARD_REVEAL_MARGIN = 16;

/**
 * Pixels to scroll so the focused field stays fully visible above the keyboard.
 * The primary action is included only when the field and action both fit.
 * Never returns a downward scroll, and never scrolls the field top above the viewport top.
 */
export function keyboardRevealScrollDelta(
  fieldTop: number,
  fieldBottom: number,
  actionBottom: number | null,
  viewportTop: number,
  viewportHeight: number,
  margin = KEYBOARD_REVEAL_MARGIN,
): number {
  const visibleBottom = viewportTop + viewportHeight;
  const limit = visibleBottom - margin;
  const bothFit =
    actionBottom != null && actionBottom - fieldTop + margin * 2 <= viewportHeight;
  const targetBottom = bothFit ? Math.max(fieldBottom, actionBottom) : fieldBottom;
  if (fieldTop >= viewportTop + margin && targetBottom <= limit) return 0;
  let delta = Math.max(0, targetBottom - limit);
  const maxDelta = Math.max(0, fieldTop - viewportTop);
  if (delta > maxDelta) delta = maxDelta;
  return delta;
}

const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "number",
  "email",
  "search",
  "tel",
  "password",
  "url",
  "time",
  "date",
  "datetime-local",
  "month",
  "week",
]);

const SKIP_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "file",
  "hidden",
  "range",
  "color",
  "image",
]);

export interface KeyboardFieldLike {
  tagName?: string;
  type?: string | null;
  isContentEditable?: boolean;
}

export interface VisibleBand {
  top: number;
  bottom: number;
}

/** True for fields that open a software keyboard or picker and can sit under the tab bar. */
export function isKeyboardFieldLike(node: KeyboardFieldLike | null | undefined): boolean {
  if (!node) return false;
  if (node.isContentEditable) return true;
  const tag = (node.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const type = (node.type || "text").toLowerCase();
  if (SKIP_INPUT_TYPES.has(type)) return false;
  return TEXT_INPUT_TYPES.has(type);
}

export function isKeyboardField(node: EventTarget | null): node is HTMLElement {
  if (!(node instanceof HTMLElement)) return false;
  if (node.isContentEditable) return true;
  if (node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) return true;
  if (!(node instanceof HTMLInputElement)) return false;
  return isKeyboardFieldLike({ tagName: "INPUT", type: node.type || node.getAttribute("type") });
}

export function visualViewportKeyboardOpen(
  innerHeight: number,
  viewportHeight: number,
  gap = KEYBOARD_VIEWPORT_GAP,
): boolean {
  return innerHeight - viewportHeight > gap;
}

export function keyboardInsetPx(
  innerHeight = typeof window === "undefined" ? 0 : window.innerHeight,
  viewport = typeof window === "undefined" ? null : window.visualViewport,
): number {
  if (!viewport) return 0;
  return Math.max(0, Math.round(innerHeight - viewport.height - viewport.offsetTop));
}

/** Desktop rail, or a mouse/trackpad with no keyboard shrink, skip padding and sheet chrome. */
export function shouldApplyKeyboardChrome(
  width = typeof window === "undefined" ? 0 : window.innerWidth,
  coarsePointer = typeof window === "undefined" ? false : window.matchMedia("(pointer: coarse)").matches,
  innerHeight = typeof window === "undefined" ? 0 : window.innerHeight,
  viewportHeight = typeof window === "undefined" ? 0 : (window.visualViewport?.height ?? window.innerHeight),
): boolean {
  if (width >= 1024) return false;
  if (!coarsePointer && !visualViewportKeyboardOpen(innerHeight, viewportHeight)) return false;
  return true;
}

export function visibleBand(
  topBarBottom: number,
  viewportOffsetTop: number,
  viewportHeight: number,
): VisibleBand {
  return {
    top: Math.max(0, topBarBottom, viewportOffsetTop),
    bottom: viewportOffsetTop + viewportHeight,
  };
}

/** Positive delta scrolls content up so a rect below the band comes into view. */
export function scrollDeltaToFit(top: number, bottom: number, band: VisibleBand, gap = FIELD_GAP): number {
  const minTop = band.top + gap;
  const maxBottom = band.bottom - gap;
  if (bottom - top > maxBottom - minTop) {
    if (top < minTop) return top - minTop;
    if (bottom > maxBottom) return Math.min(bottom - maxBottom, top - minTop);
    return 0;
  }
  if (top < minTop) return top - minTop;
  if (bottom > maxBottom) return bottom - maxBottom;
  return 0;
}

function focusedKeyboardField(): HTMLElement | null {
  const active = document.activeElement;
  return isKeyboardField(active) ? active : null;
}

function isScrollable(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  const overflowY = style.overflowY;
  if (overflowY !== "auto" && overflowY !== "scroll" && overflowY !== "overlay") return false;
  return el.scrollHeight > el.clientHeight + 1;
}

export function scrollContainerFor(field: HTMLElement): HTMLElement | Window {
  let node: HTMLElement | null = field.parentElement;
  while (node && node !== document.documentElement) {
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return window;
}

function scrollByClamped(scroller: HTMLElement | Window, delta: number): void {
  // Keyboard reveal may only scroll upward, never down toward the keys.
  if (delta < 0.5) return;
  programmaticScroll = true;
  if (scroller === window) window.scrollBy(0, delta);
  else scroller.scrollBy(0, delta);
  programmaticScroll = false;
}

function actionScope(field: HTMLElement): ParentNode {
  return field.closest("[data-keyboard-scope], dialog, [role='dialog'], form, .surface-card") ?? document;
}

export function findPrimaryAction(field: HTMLElement): HTMLElement | null {
  const scope = actionScope(field);
  const marked = scope.querySelector<HTMLElement>("[data-keyboard-action]");
  if (marked) return marked;
  const submit = scope.querySelector<HTMLElement>("button[type='submit'], input[type='submit']");
  if (submit) return submit;
  return null;
}

function clearStickyActions(): void {
  document.querySelectorAll<HTMLElement>("[data-keyboard-sticky]").forEach((el) => {
    el.removeAttribute("data-keyboard-sticky");
  });
}

interface RevealScrollMemory {
  scroller: HTMLElement | Window;
  before: number;
  after: number;
  userScrolled: boolean;
}

let revealMemory: RevealScrollMemory | null = null;
let programmaticScroll = false;

function scrollerTop(scroller: HTMLElement | Window): number {
  return scroller instanceof HTMLElement ? scroller.scrollTop : window.scrollY;
}

function setScrollerTop(scroller: HTMLElement | Window, top: number): void {
  if (scroller instanceof HTMLElement) scroller.scrollTop = top;
  else window.scrollTo(window.scrollX, top);
}

export function revealFocusedField(field: HTMLElement): void {
  const scroller = scrollContainerFor(field);
  const action = findPrimaryAction(field);
  const fieldRect = field.getBoundingClientRect();
  const actionRect = action?.getBoundingClientRect() ?? null;
  const viewport = window.visualViewport;
  const screenTop = viewport?.offsetTop ?? 0;
  // A sheet's title row stays on top of its fields.
  const viewportTop = Math.max(screenTop, field.closest("dialog")?.querySelector("[data-sheet-head]")?.getBoundingClientRect().bottom ?? 0);
  const viewportHeight = screenTop + (viewport?.height ?? window.innerHeight) - viewportTop;
  const delta = keyboardRevealScrollDelta(
    fieldRect.top,
    fieldRect.bottom,
    actionRect?.bottom ?? null,
    viewportTop,
    viewportHeight,
  );
  if (delta === 0) return;
  const before = revealMemory?.scroller === scroller ? revealMemory.before : scrollerTop(scroller);
  scrollByClamped(scroller, delta);
  revealMemory = { scroller, before, after: scrollerTop(scroller), userScrolled: revealMemory?.userScrolled ?? false };
}

export function noteRevealUserScroll(): void {
  if (!revealMemory || programmaticScroll) return;
  revealMemory.userScrolled = true;
}

/** Restore the pre-reveal scroll if the keyboard closed and the user has not scrolled since. */
export function restoreRevealScroll(): void {
  const memory = revealMemory;
  revealMemory = null;
  if (!memory || memory.userScrolled) return;
  programmaticScroll = true;
  setScrollerTop(memory.scroller, memory.before);
  programmaticScroll = false;
}

function applyKeyboardChrome(open: boolean): void {
  const root = document.documentElement;
  const chrome = open && shouldApplyKeyboardChrome();
  const inset = chrome ? keyboardInsetPx() : 0;
  const vvHeight = window.visualViewport?.height ?? window.innerHeight;
  if (chrome) root.dataset.keyboardOpen = "true";
  else {
    delete root.dataset.keyboardOpen;
    clearStickyActions();
  }
  root.style.setProperty("--keyboard-inset", `${inset}px`);
  root.style.setProperty("--vv-height", `${Math.round(vvHeight)}px`);
}

/**
 * Tracks whether a keyboard field in the app shell is focused.
 * Focus is the source of truth so the tab bar hides even before the keyboard animates;
 * visualViewport resize updates the inset and re-scrolls the focused field.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let frame = 0;
    let revealTimer = 0;

    const sync = () => {
      const field = focusedKeyboardField();
      const next = !!field;
      setOpen(next);
      applyKeyboardChrome(next);
      return field;
    };

    const scheduleReveal = (field: HTMLElement | null) => {
      if (!field) return;
      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(() => {
        revealFocusedField(field);
        revealTimer = window.setTimeout(() => revealFocusedField(field), 280);
      }, 40);
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isKeyboardField(event.target)) return;
      const field = event.target;
      setOpen(true);
      applyKeyboardChrome(true);
      scheduleReveal(field);
    };

    const onFocusOut = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        queueMicrotask(() => {
          const field = sync();
          if (field) scheduleReveal(field);
          else {
            clearStickyActions();
            restoreRevealScroll();
          }
        });
      });
    };

    let revealing = false;
    let lastViewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const onViewport = () => {
      const field = sync();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      if (viewportHeight > lastViewportHeight + 80) restoreRevealScroll();
      lastViewportHeight = viewportHeight;
      if (!field || revealing) return;
      revealing = true;
      revealFocusedField(field);
      requestAnimationFrame(() => {
        revealing = false;
      });
    };

    const onUserScroll = () => noteRevealUserScroll();

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    window.visualViewport?.addEventListener("resize", onViewport);
    window.visualViewport?.addEventListener("scroll", onViewport);
    window.addEventListener("resize", onViewport);
    window.addEventListener("wheel", onUserScroll, { passive: true });
    window.addEventListener("touchmove", onUserScroll, { passive: true });
    sync();

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      window.visualViewport?.removeEventListener("resize", onViewport);
      window.visualViewport?.removeEventListener("scroll", onViewport);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("wheel", onUserScroll);
      window.removeEventListener("touchmove", onUserScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(revealTimer);
      applyKeyboardChrome(false);
    };
  }, []);

  return open;
}

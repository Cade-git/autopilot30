"use client";

import { useEffect, useState } from "react";

/** Gap between layout and visual viewports that usually means the software keyboard is up. */
export const KEYBOARD_VIEWPORT_GAP = 150;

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

function focusedKeyboardField(): HTMLElement | null {
  const active = document.activeElement;
  return isKeyboardField(active) ? active : null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Card/form for in-page fields; the field itself inside a sheet so the action stays reachable. */
export function revealTarget(field: HTMLElement): HTMLElement {
  if (field.closest("dialog, [role='dialog']")) return field;
  return field.closest("form") ?? field.closest(".surface-card") ?? field;
}

export function revealFocusedField(field: HTMLElement): void {
  revealTarget(field).scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

function applyKeyboardChrome(open: boolean): void {
  const root = document.documentElement;
  const inset = open ? keyboardInsetPx() : 0;
  const vvHeight = window.visualViewport?.height ?? window.innerHeight;
  root.dataset.keyboardOpen = open ? "true" : "false";
  root.style.setProperty("--keyboard-inset", `${inset}px`);
  root.style.setProperty("--vv-height", `${Math.round(vvHeight)}px`);
}

/**
 * Tracks whether a keyboard field in the app shell is focused.
 * Focus is the source of truth so the tab bar hides even before the keyboard animates;
 * visualViewport resize confirms the inset and re-scrolls the focused card.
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
      revealTimer = window.setTimeout(() => revealFocusedField(field), 40);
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
        });
      });
    };

    const onViewport = () => {
      const field = sync();
      if (field) revealFocusedField(field);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    window.visualViewport?.addEventListener("resize", onViewport);
    window.visualViewport?.addEventListener("scroll", onViewport);
    window.addEventListener("resize", onViewport);
    sync();

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      window.visualViewport?.removeEventListener("resize", onViewport);
      window.visualViewport?.removeEventListener("scroll", onViewport);
      window.removeEventListener("resize", onViewport);
      cancelAnimationFrame(frame);
      window.clearTimeout(revealTimer);
      applyKeyboardChrome(false);
    };
  }, []);

  return open;
}

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isKeyboardFieldLike,
  KEYBOARD_VIEWPORT_GAP,
  visualViewportKeyboardOpen,
} from "@/lib/ui/useKeyboardOpen";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("keyboard field detection", () => {
  it("treats text-like inputs, textarea, select, and contenteditable as keyboard fields", () => {
    expect(isKeyboardFieldLike({ tagName: "INPUT" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "number" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "email" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "tel" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "TEXTAREA" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "SELECT" })).toBe(true);
    expect(isKeyboardFieldLike({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("ignores controls that do not open a typing keyboard", () => {
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "checkbox" })).toBe(false);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "radio" })).toBe(false);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "button" })).toBe(false);
    expect(isKeyboardFieldLike({ tagName: "INPUT", type: "file" })).toBe(false);
    expect(isKeyboardFieldLike({ tagName: "BUTTON" })).toBe(false);
    expect(isKeyboardFieldLike(null)).toBe(false);
  });

  it("treats a visualViewport shrink over ~150px as the keyboard", () => {
    expect(KEYBOARD_VIEWPORT_GAP).toBe(150);
    expect(visualViewportKeyboardOpen(844, 844)).toBe(false);
    expect(visualViewportKeyboardOpen(844, 700)).toBe(false);
    expect(visualViewportKeyboardOpen(844, 693)).toBe(true);
    expect(visualViewportKeyboardOpen(844, 500)).toBe(true);
  });
});

describe("bottom nav keyboard hide", () => {
  it("hides the four-tab glass bar from the keyboard hook and keeps tap targets", () => {
    const nav = read("components/layout/BottomNav.tsx");
    const hook = read("lib/ui/useKeyboardOpen.ts");
    const css = read("app/globals.css");
    const screen = read("components/layout/AppScreen.tsx");

    expect(nav).toContain("useKeyboardOpen");
    expect(nav).toContain('{ href: "/today", label: "Today"');
    expect(nav).toContain('{ href: "/meals", label: "Meals"');
    expect(nav).toContain('{ href: "/groceries", label: "Groceries"');
    expect(nav).toContain('{ href: "/progress", label: "Progress"');
    expect(nav).toContain("min-h-[54px]");
    expect(nav).toContain("nav-sled");
    expect(nav).toContain("glass-nav");
    expect(nav).toContain("pointer-events-none");
    expect(nav).toContain("invisible");
    expect(nav).toContain("aria-hidden");
    expect(nav).toContain("motion-reduce:transition-none");

    expect(hook).toContain("focusin");
    expect(hook).toContain("focusout");
    expect(hook).toContain("requestAnimationFrame");
    expect(hook).toContain("queueMicrotask");
    expect(hook).toContain("visualViewport");
    expect(hook).toContain("scrollIntoView");
    expect(hook).toContain("prefers-reduced-motion");

    expect(css).toContain('html[data-keyboard-open="true"]');
    expect(css).toContain("scroll-margin-bottom");
    expect(css).toContain("--keyboard-inset");
    expect(screen).toContain("app-main");
  });
});

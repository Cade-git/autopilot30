import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WarmLink } from "@/components/layout/WarmLink";
import { createFilmingState } from "@/lib/demoSeed";
import type { AppState } from "@/lib/types";

const world = vi.hoisted(() => ({ pathname: "/today", state: null as AppState | null, links: [] as ComponentProps<typeof WarmLink>[] }));
vi.mock("next/navigation", () => ({ usePathname: () => world.pathname, useRouter: () => ({ push() {}, replace() {} }) }));
vi.mock("@/lib/store", () => ({ useApp: () => ({ state: world.state, today: "2027-01-12" }) }));
vi.mock("@/components/layout/WarmLink", () => ({
  WarmLink: (props: ComponentProps<typeof WarmLink>) => {
    world.links.push(props);
    return createElement("a", { href: String(props.href), "aria-current": props["aria-current"] }, props.children);
  },
}));

import { BottomNav } from "@/components/layout/BottomNav";
import {
  isKeyboardFieldLike,
  KEYBOARD_VIEWPORT_GAP,
  keyboardRevealScrollDelta,
  scrollDeltaToFit,
  shouldApplyKeyboardChrome,
  visibleBand,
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

describe("the four tabs", () => {
  afterEach(() => vi.unstubAllGlobals());
  const draw = (pathname: string, state: AppState | null = createFilmingState("2027-01-12")) => {
    Object.assign(world, { pathname, state, links: [] });
    return renderToStaticMarkup(createElement(BottomNav));
  };
  const words = (html: string) => [...html.matchAll(/<a href="(\/\w+)"( aria-current="page")?>(.*?)<\/a>/g)].map(([, href, here, inside]) => [href, inside.replace(/<[^>]+>/g, ""), !!here]);

  it("are Today, Meals, Groceries and Progress, with the open one marked", () => {
    expect(words(draw("/meals"))).toEqual([["/today", "Today", false], ["/meals", "Meals", true], ["/groceries", "Groceries", false], ["/progress", "Progress", false]]);
    expect(words(draw("/settings")).map(([, , here]) => here)).toEqual([false, false, false, false]);
  });

  it("stay away until there is a plan, and off every other page", () => {
    expect(draw("/today", null)).toBe("");
    expect(draw("/onboarding")).toBe("");
  });

  it("load the saved page itself without a connection, and leave the tap alone with one", () => {
    draw("/today");
    const assign = vi.fn();
    const preventDefault = vi.fn();
    const tap = (href: string) => world.links.find((link) => link.href === href)!.onClick!({ preventDefault } as never);
    vi.stubGlobal("window", { location: { assign } });
    vi.stubGlobal("navigator", { onLine: true });
    tap("/meals");
    expect(preventDefault).not.toHaveBeenCalled();
    vi.stubGlobal("navigator", { onLine: false });
    tap("/meals");
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(assign.mock.calls).toEqual([["/meals"]]);
  });
});

describe("bottom nav keyboard hide", () => {
  it("hides the four-tab glass bar from the keyboard hook and keeps tap targets", () => {
    const nav = read("components/layout/BottomNav.tsx");
    const hook = read("lib/ui/useKeyboardOpen.ts");
    const css = read("app/globals.css");
    const screen = read("components/layout/AppScreen.tsx");

    expect(nav).toContain("useKeyboardOpen");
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
    expect(hook).toContain("scrollBy");
    expect(hook).toContain("getBoundingClientRect");
    expect(hook).not.toContain("scrollIntoView");
    expect(hook).toContain("data-keyboard-action");
    expect(hook).toContain('field.closest("[data-keyboard-scope], dialog, [role=\'dialog\'], form, .surface-card")');
    expect(read("components/food/FoodPrefEditor.tsx")).toContain('data-keyboard-scope=""');

    expect(css).toContain('html[data-keyboard-open="true"]');
    expect(css).toContain("scroll-margin-bottom");
    expect(css).toContain("--keyboard-inset");
    expect(css).toContain("var(--content-bottom) + var(--keyboard-inset, 0px)");
    expect(css).toContain("max-width: 1023px");
    expect(css).toContain("data-keyboard-sticky");
    expect(screen).toContain("app-main");
  });
});

describe("keyboard reveal math", () => {
  it("clamps a field into the visible band without centering it off-screen", () => {
    const band = visibleBand(56, 0, 508);
    expect(band).toEqual({ top: 56, bottom: 508 });
    expect(scrollDeltaToFit(80, 124, band)).toBe(0);
    expect(scrollDeltaToFit(-78, -34, band)).toBe(-78 - (56 + 8));
    expect(scrollDeltaToFit(727, 771, band)).toBe(771 - (508 - 8));
  });

  it("skips keyboard chrome on desktop and on a mouse with no viewport shrink", () => {
    expect(shouldApplyKeyboardChrome(1280, true, 800, 800)).toBe(false);
    expect(shouldApplyKeyboardChrome(390, false, 844, 844)).toBe(false);
    expect(shouldApplyKeyboardChrome(390, false, 844, 508)).toBe(true);
    expect(shouldApplyKeyboardChrome(390, true, 844, 844)).toBe(true);
  });

  it("does not scroll when the weigh-in field and Save are already above the keyboard line", () => {
    expect(keyboardRevealScrollDelta(567, 619, 675, 0, 844)).toBe(0);
    expect(keyboardRevealScrollDelta(567, 619, 675, 0, 508)).toBe(675 - (508 - 16));
    expect(keyboardRevealScrollDelta(348, 400, 444, 0, 508)).toBe(0);
  });

  it("keeps the Settings weight field on screen when Save plan cannot fit with it", () => {
    expect(keyboardRevealScrollDelta(208, 260, 820, 0, 508)).toBe(0);
    expect(keyboardRevealScrollDelta(208, 260, 820, 0, 844)).toBe(0);
  });
});

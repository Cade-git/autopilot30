import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WarmLink } from "@/components/layout/WarmLink";
import { createFilmingState } from "@/lib/demoSeed";
import type { AppState } from "@/lib/types";

const world = vi.hoisted(() => ({ pathname: "/today", state: null as AppState | null, links: [] as ComponentProps<typeof WarmLink>[], push: vi.fn() }));
// Drawn on the server, React would not read which tab is ahead of the address, or let a tap move the highlight.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useSyncExternalStore: (_: unknown, get: () => unknown) => get(),
  useOptimistic: (value: unknown) => [value, () => {}],
}));
vi.mock("next/navigation", () => ({ usePathname: () => world.pathname, useRouter: () => ({ push: world.push, replace() {} }) }));
vi.mock("@/lib/store", () => ({ useApp: () => ({ state: world.state, today: "2027-01-12" }) }));
vi.mock("@/components/layout/WarmLink", () => ({
  WarmLink: (props: ComponentProps<typeof WarmLink>) => {
    world.links.push(props);
    return createElement("a", { href: String(props.href), "aria-current": props["aria-current"] }, props.children);
  },
}));

import { BottomNav } from "@/components/layout/BottomNav";
import { tabAhead, tabHeading } from "@/lib/ui/tabSwipe";
import {
  isKeyboardFieldLike,
  KEYBOARD_VIEWPORT_GAP,
  keyboardRevealScrollDelta,
  shouldApplyKeyboardChrome,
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

  describe("tapped while it is open", () => {
    const assign = vi.fn();
    const scrollTo = vi.fn();
    const tap = (href: string, { onLine = true, reduced = false } = {}) => {
      vi.stubGlobal("window", { location: { assign }, scrollTo, matchMedia: () => ({ matches: reduced }) });
      vi.stubGlobal("navigator", { onLine });
      const link = world.links.find((l) => l.href === href)!;
      let stopped = false;
      const event = { preventDefault: () => { stopped = true; } };
      link.onClick!(event as never);
      if (!stopped) link.onNavigate!(event as never);
    };
    afterEach(() => {
      tabAhead.set(null);
      tabHeading.set(null);
      vi.unstubAllEnvs();
      for (const spy of [world.push, assign, scrollTo]) spy.mockClear();
    });

    it("goes back to its top and opens nothing, with or without a connection", () => {
      draw("/meals");
      tap("/meals");
      tap("/meals", { onLine: false });
      expect(scrollTo.mock.calls).toEqual([[{ top: 0, behavior: "smooth" }], [{ top: 0, behavior: "smooth" }]]);
      expect(world.push).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
    });

    it("jumps there when less motion is asked for", () => {
      draw("/groceries");
      tap("/groceries", { reduced: true });
      expect(scrollTo.mock.calls).toEqual([[{ top: 0, behavior: "auto" }]]);
    });

    it("goes by the tab in front while the address is still on its way, and a tap on the one just left goes back to it", () => {
      tabAhead.set("/meals");
      draw("/today");
      tap("/meals");
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(world.push).not.toHaveBeenCalled();
      tap("/today");
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(world.push.mock.calls).toEqual([["/today", { scroll: false }]]);
      expect(tabAhead.get()).toBe("/today");
    });

    it("leaves the page alone while a swipe is changing the tab, from Settings, and with the pager switched off", () => {
      tabHeading.set("/meals");
      draw("/today");
      tap("/today");
      tap("/meals");
      tabHeading.set(null);
      draw("/settings");
      tap("/meals");
      vi.stubEnv("NEXT_PUBLIC_TAB_PAGER", "false");
      draw("/meals");
      tap("/meals");
      expect(scrollTo).not.toHaveBeenCalled();
      expect(world.push).toHaveBeenCalledTimes(4);
    });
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

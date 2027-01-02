import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ pathname: "/today", screens: ["today", "meals", "groceries", "progress"], made: 0 }));

vi.mock("next/navigation", () => ({ usePathname: () => world.pathname, useRouter: () => ({ push() {}, replace() {} }) }));
vi.mock("@/lib/store", () => ({ useApp: () => ({ state: { profile: {} }, accountUser: "someone" }) }));
vi.mock("@/app/error", () => ({ default: () => null }));
// The pager asks for the four screens in the order of the tab bar. Each stands in as a labelled block.
vi.mock("next/dynamic", () => ({
  default: () => {
    const name = world.screens[world.made++];
    return () => createElement("section", { "data-screen": name }, `${name} screen`);
  },
}));

import { TabPager } from "@/components/layout/TabPager";
import { liftSpeed, STILL_MS } from "@/lib/ui/tabSwipe";

const draw = (pathname: string) => {
  world.pathname = pathname;
  return renderToStaticMarkup(createElement(TabPager, null, createElement("article", null, "the route itself")));
};

describe("the tab pager", () => {
  it("draws the tab the address names, and not the route a second time", () => {
    for (const tab of ["today", "meals", "groceries", "progress"]) {
      const html = draw(`/${tab}`);
      expect(html).toContain(`data-tab-pane="/${tab}"`);
      expect(html).toContain(`${tab} screen`);
      expect(html).not.toContain("the route itself");
    }
  });

  it("draws one tab first: the others join later, when the phone is idle", () => {
    expect(draw("/meals").match(/data-tab-pane=/g)).toHaveLength(1);
  });

  it("steps aside on every screen that is not a tab", () => {
    for (const path of ["/settings", "/meals/import", "/account", "/onboarding"]) {
      const html = draw(path);
      expect(html).toContain("the route itself");
      expect(html).not.toContain("data-tab-pane=");
      expect(html).toMatch(/<div[^>]*data-tab-pager=""[^>]*hidden=""/);
    }
  });
});

describe("a flick or a placed finger", () => {
  it("reads the speed of the last move when the finger lifts at once", () => {
    expect(liftSpeed(100, 80, 1000, 980, 1005)).toBe(1);
    expect(liftSpeed(80, 100, 1000, 980, 1005)).toBe(-1);
  });

  it("reads no speed once the finger has rested before lifting", () => {
    expect(liftSpeed(100, 80, 1000, 980, 1000 + STILL_MS + 1)).toBe(0);
  });

  it("reads no speed from two moves at the same instant", () => {
    expect(liftSpeed(100, 80, 1000, 1000, 1001)).toBe(0);
  });
});

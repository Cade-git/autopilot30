import { afterEach, describe, expect, it } from "vitest";
import { followOffset, isTabPath, neighbourTab, readDirection, remembersPlace, shownTab, swipeCommits, swipeMayStart, tabAhead } from "@/lib/ui/tabSwipe";

describe("swiping between the four tabs", () => {
  it("goes to the next tab on a swipe left and the one before on a swipe right, and nowhere past the ends", () => {
    expect(neighbourTab("/today", -40)).toBe("/meals");
    expect(neighbourTab("/meals", 40)).toBe("/today");
    expect(neighbourTab("/groceries", -1)).toBe("/progress");
    expect(neighbourTab("/today", 40)).toBeNull();
    expect(neighbourTab("/progress", -40)).toBeNull();
  });

  it("never starts in the strip iOS uses to go back, on a sideways scroller, or on a wide screen", () => {
    expect(swipeMayStart(10, 390, false)).toBe(false);
    expect(swipeMayStart(380, 390, false)).toBe(false);
    expect(swipeMayStart(200, 390, false)).toBe(true);
    expect(swipeMayStart(200, 390, true)).toBe(false);
    expect(swipeMayStart(600, 1280, false)).toBe(false);
  });

  it("waits, then tells a sideways move from a scroll, and leaves a thumb's diagonal arc to the scroll", () => {
    expect(readDirection(4, 3)).toBeNull();
    expect(readDirection(30, 4)).toBe("swipe");
    expect(readDirection(4, 30)).toBe("scroll");
    expect(readDirection(20, 20)).toBe("scroll");
    expect(readDirection(-24, 14)).toBe("swipe");
  });

  it("follows the finger towards a tab and holds back where there is none", () => {
    expect(followOffset(-100, true)).toBe(-100);
    expect(Math.abs(followOffset(100, false))).toBeLessThan(30);
  });

  it("finishes past a third of the screen or on a quick flick, and not on a short slow move or a flick back", () => {
    expect(swipeCommits(-150, -0.1, 390)).toBe(true);
    expect(swipeCommits(-60, -0.8, 390)).toBe(true);
    expect(swipeCommits(-60, -0.1, 390)).toBe(false);
    expect(swipeCommits(-10, -2, 390)).toBe(false);
    expect(swipeCommits(-200, 0.6, 390)).toBe(false);
    expect(swipeCommits(0, 0, 390)).toBe(false);
  });

  it("opens Today on today every time and the other tabs where they were left", () => {
    expect(remembersPlace("/today")).toBe(false);
    expect(["/meals", "/groceries", "/progress"].every((t) => remembersPlace(t as "/meals"))).toBe(true);
  });
});

describe("the tab that shows ahead of the address", () => {
  afterEach(() => tabAhead.set(null));

  it("shows the tab that was asked for at once, and only on a tab screen", () => {
    expect(shownTab("/today", null)).toBe("/today");
    expect(shownTab("/today", "/meals")).toBe("/meals");
    expect(shownTab("/settings", "/meals")).toBeNull();
    expect(isTabPath("/settings")).toBe(false);
  });

  it("tells whoever is listening, once per change", () => {
    let told = 0;
    const stop = tabAhead.subscribe(() => told++);
    tabAhead.set("/meals");
    tabAhead.set("/meals");
    expect(told).toBe(1);
    expect(tabAhead.get()).toBe("/meals");
    stop();
    tabAhead.set(null);
    expect(told).toBe(1);
  });
});

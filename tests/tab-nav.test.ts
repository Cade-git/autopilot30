import { describe, expect, it } from "vitest";
import {
  isTabPath,
  lockDirection,
  rubberBand,
  shouldCommitSwipe,
  startsInEdgeZone,
  swipeTarget,
  tabIndex,
} from "@/lib/ui/tabNav";

describe("tab swipe math", () => {
  it("recognizes the four tab paths in order", () => {
    expect(isTabPath("/today")).toBe(true);
    expect(isTabPath("/settings")).toBe(false);
    expect(tabIndex("/meals")).toBe(1);
    expect(tabIndex("/progress")).toBe(3);
  });

  it("leaves the left edge alone and locks the first clear direction", () => {
    expect(startsInEdgeZone(12)).toBe(true);
    expect(startsInEdgeZone(40)).toBe(false);
    expect(lockDirection(4, 3)).toBe("pending");
    expect(lockDirection(18, 4)).toBe("horizontal");
    expect(lockDirection(4, 18)).toBe("vertical");
  });

  it("rubber-bands at the ends and commits on distance or velocity", () => {
    expect(rubberBand(80, 0)).toBe(28);
    expect(rubberBand(-80, 3)).toBe(-28);
    expect(rubberBand(-80, 1)).toBe(-80);
    expect(shouldCommitSwipe(-90, 375, 0.1)).toBe(true);
    expect(shouldCommitSwipe(-20, 375, 0.6)).toBe(true);
    expect(shouldCommitSwipe(-20, 375, 0.1)).toBe(false);
    expect(swipeTarget(0, -40)).toBe(1);
    expect(swipeTarget(0, 40)).toBe(0);
    expect(swipeTarget(3, -40)).toBe(3);
  });
});

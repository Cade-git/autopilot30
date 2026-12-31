import { describe, expect, it } from "vitest";
import { lockScroll } from "@/components/ui/lockScroll";
import { CLOSE_DISTANCE, movePull, pullCloses, startPull } from "@/lib/ui/sheetDrag";

/** A finger that goes down at 100 and visits each place 16 ms apart. */
function drag(...ys: number[]) {
  let pull = startPull(100, 0);
  let offset = 0;
  ys.forEach((y, i) => ({ pull, offset } = movePull(pull, y, (i + 1) * 16)));
  return { pull, offset };
}

describe("pulling a sheet down to close it", () => {
  it("leaves a tap on the header a tap", () => {
    const { pull, offset } = drag(102, 104);
    expect(offset).toBe(0);
    expect(pullCloses(pull)).toBe(false);
  });

  it("follows the finger down, and never above where the sheet rests", () => {
    expect(drag(120, 160).offset).toBe(60);
    expect(drag(120, 60).offset).toBe(0);
  });

  it("closes past the distance, however slowly", () => {
    const { pull } = drag(150, 200, 100 + CLOSE_DISTANCE + 1, 100 + CLOSE_DISTANCE + 2);
    expect(pullCloses(pull)).toBe(true);
  });

  it("springs back from a short, slow pull", () => {
    expect(pullCloses(drag(110, 120, 130, 135).pull)).toBe(false);
  });

  it("closes on a quick flick that has not gone far", () => {
    expect(pullCloses(drag(110, 150).pull)).toBe(true);
  });

  it("stays open when the finger is moving back up as it lets go", () => {
    expect(pullCloses(drag(200, 300, 280).pull)).toBe(false);
  });
});

describe("the page behind a sheet", () => {
  it("is held on the page's own scroller with the scrollbar's room kept, and let go as it was", () => {
    const root = { style: { overflow: "", scrollbarGutter: "auto" } } as unknown as HTMLElement;
    const first = lockScroll(root, 15);
    const second = lockScroll(root, 15);
    expect(root.style).toMatchObject({ overflow: "hidden", scrollbarGutter: "stable" });
    second();
    expect(root.style.overflow).toBe("hidden");
    first();
    expect(root.style).toMatchObject({ overflow: "", scrollbarGutter: "auto" });
    lockScroll(root, 0);
    expect(root.style.scrollbarGutter).toBe("auto");
  });
});

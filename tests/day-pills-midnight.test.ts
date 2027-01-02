/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { StreakHeader } from "@/components/today/StreakHeader";
import { createFilmingState } from "@/lib/demoSeed";

afterEach(() => vi.restoreAllMocks());

it("keeps the highlight on the day being looked at when midnight moves the row of day pills on", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Nothing is laid out here, so each pill gets the place it would have: 49px further along than the one before it.
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return [...(this.parentElement?.querySelectorAll("button") ?? [])].indexOf(this as HTMLButtonElement) * 49;
  });
  vi.spyOn(HTMLElement.prototype, "animate").mockReturnValue({ cancel() {} } as Animation);
  const day = createFilmingState("2027-01-12").plan[4];
  const box = document.createElement("div");
  const root = createRoot(box);
  const onDay = (currentDay: number) => {
    act(() => root.render(createElement(StreakHeader, { day, currentDay, finished: false, followed: 0, onChangeDay: () => {} })));
    return box.querySelector<HTMLElement>(".sled")!.style.transform;
  };
  expect(onDay(8)).toBe("translate3d(147px, 0px, 0)");
  expect(onDay(9)).toBe("translate3d(98px, 0px, 0)");
  act(() => root.unmount());
});

/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkoutRunner } from "@/components/today/WorkoutRunner";
import type { GuidedRoutine } from "@/lib/logic/workouts";
import { routineForDay } from "@/lib/logic/routines";

const base = routineForDay("home", 1);
const [move] = base.moves;
const routine: GuidedRoutine = { ...base, moves: [{ ...move, sets: 2, reps: "10", durationSec: undefined, restSec: 40 }] };

let root: Root;
const onClose = vi.fn();
const onSave = vi.fn();
const button = (label: string) => [...document.querySelectorAll("button")].find((el) => el.textContent?.trim() === label)!;
const press = (label: string) => act(async () => button(label).click());
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** The seconds in the ring. */
const left = () => document.querySelector("dialog .tabular-nums.leading-none")!.textContent;
const status = () => document.querySelector('[role="status"]')!.textContent;

beforeEach(async () => {
  vi.useFakeTimers();
  // As a browser does: an opened dialog starts on its first button.
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.open = true;
    this.querySelector("button")!.focus();
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(createElement(WorkoutRunner, { routine, onClose, onSave })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("the guided workout", () => {
  it("opens on the exercise, not on Close", () => {
    expect(document.activeElement?.textContent).toBe(move.name);
  });

  it("counts the time a phone was dark as rest", async () => {
    await press("Complete set");
    await wait(5_000);
    expect(left()).toBe("35");
    // Asleep: the clock goes on, the ticks do not.
    vi.setSystemTime(Date.now() + 20_000);
    await wait(1_000);
    expect(left()).toBe("14");
    vi.setSystemTime(Date.now() + 60_000);
    await wait(1_000);
    await wait(10);
    expect(status()).toContain("Set 2 of 2");
    expect(status()).not.toContain("Rest");
  });

  it("does not count a pause", async () => {
    await press("Complete set");
    await wait(5_000);
    await press("Pause");
    vi.setSystemTime(Date.now() + 60_000);
    await wait(3_000);
    await press("Resume");
    await wait(1_000);
    expect(left()).toBe("34");
  });

  it("keeps a finished workout whichever way they leave, and never half of one", async () => {
    await press("Complete set");
    await press("Close");
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    await press("Skip Rest");
    await press("Complete set");
    expect(status()).toBe("Workout complete");
    await press("Close");
    await act(async () => void document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(onSave.mock.calls.map(([summary]) => summary.completedSets)).toEqual([2, 2]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the screen on until the last set is done", async () => {
    await act(async () => root.unmount());
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ addEventListener() {}, release }));
    vi.stubGlobal("navigator", { ...navigator, wakeLock: { request } });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(createElement(WorkoutRunner, { routine, onClose, onSave })));
    expect(request).toHaveBeenCalledWith("screen");
    await press("Complete set");
    await press("Skip Rest");
    expect(release).not.toHaveBeenCalled();
    await press("Complete set");
    expect(release).toHaveBeenCalledTimes(1);
  });
});

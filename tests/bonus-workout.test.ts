import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Button } from "@/components/ui/Button";
import { routineForDay } from "@/lib/logic/routines";

/** What each button on the last drawing says and does. */
const buttons = vi.hoisted((): ComponentProps<typeof Button>[] => []);
vi.mock("@/components/ui/Button", () => ({
  Button: (props: ComponentProps<typeof Button>) => {
    buttons.push(props);
    return createElement("button", { type: "button" }, props.children);
  },
}));

import { BonusWorkoutSheet } from "@/components/today/BonusWorkoutSheet";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("bonus workout UI", () => {
  it("opens a bottom sheet from Bonus Workout on Today", () => {
    const extras = read("components/today/OptionalExtras.tsx");
    expect(extras).toContain("BonusWorkoutSheet");
    expect(extras).toContain("setWorkoutOpen(true)");
    expect(extras).not.toContain("onClick={toggleWorkout}");
    expect(extras).toContain("markWorkoutDone");
    expect(extras).toContain("unmarkWorkout");
  });

  it("shows the day's routine, and the button marks that routine done or takes it back", () => {
    const routine = routineForDay("home", 3);
    const toggled: unknown[] = [];
    const draw = (done: boolean) => {
      buttons.length = 0;
      return renderToStaticMarkup(createElement(BonusWorkoutSheet, {
        dayNumber: 3, done, mode: "home" as const, onMode() {}, onSave() {}, onClose() {}, onToggle: (made: unknown) => toggled.push(made),
      })).replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
    };
    const press = (words: string) => (buttons.find((button) => button.children === words)!.onClick as () => void)();

    const open = draw(false);
    expect(open).toContain('aria-label="Bonus workout"');
    expect(open).toContain(routine.title);
    expect(open).toContain("no-gym circuit");
    for (const move of routine.moves) expect(open).toContain(move.name);
    expect(open.match(/>Swap</g)).toHaveLength(routine.moves.length);
    expect(open).toContain("Walks count");
    expect(open).toContain("Skipping extras is always fine");
    expect(buttons.map((button) => button.children)).toEqual(["Start Workout", "Mark Workout Done"]);
    press("Mark Workout Done");

    expect(draw(true)).toContain("Marked Done");
    expect(buttons.map((button) => button.children)).toEqual(["Start Workout", "Undo"]);
    press("Undo");
    expect(toggled).toEqual([routine, routine]);
  });

  it("logs Mark Workout Done through the same workout store Progress reads", () => {
    const extras = read("components/today/OptionalExtras.tsx");
    const store = read("lib/store.tsx");
    const history = read("components/progress/WorkoutHistory.tsx");
    expect(extras).toContain("app.markWorkoutDone(date, routine)");
    expect(extras).toContain("app.unmarkWorkout(date)");
    expect(store).toContain("upsertQuickWorkoutLog");
    expect(store).toContain("removeQuickWorkoutLog");
    expect(store).toContain("appendWorkoutLog");
    expect(history).toContain("workoutStats");
    expect(read("components/screens/Progress.tsx")).toContain("state.workoutLogs");
  });

  it("keeps the runner overlay flush and exposes Complete set for holds and reps", () => {
    const runner = read("components/today/WorkoutRunner.tsx");
    expect(runner).toContain("!mt-0");
    expect(runner).toContain("createPortal");
    expect(runner).toContain("Complete set");
    expect(runner).toContain("timedHold");
    expect(runner).toContain("repSet");
    expect(runner).toContain("showTimerControls");
    expect(runner).toContain("Resume");
    expect(runner).toContain("rgb(var(--accent))");
    expect(runner).not.toContain('phase === "work" && !timed && (');
  });
});

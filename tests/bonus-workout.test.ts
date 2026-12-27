import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bonusWorkoutsForDay, GYM_ROUTINES, gymRoutine, NO_GYM_ROUTINES, noGymRoutine } from "@/lib/bonusWorkout";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("bonus workout rotation", () => {
  it("ships 5–6 no-gym and gym routines with concrete moves", () => {
    expect(NO_GYM_ROUTINES.length).toBeGreaterThanOrEqual(5);
    expect(NO_GYM_ROUTINES.length).toBeLessThanOrEqual(6);
    expect(GYM_ROUTINES.length).toBeGreaterThanOrEqual(5);
    expect(GYM_ROUTINES.length).toBeLessThanOrEqual(6);
    for (const routine of [...NO_GYM_ROUTINES, ...GYM_ROUTINES]) {
      expect(routine.moves.length).toBeGreaterThanOrEqual(4);
      expect(routine.moves.every((m) => m.name && m.detail)).toBe(true);
    }
    expect(NO_GYM_ROUTINES.every((r) => r.durationMin === 15 && r.equipment === "none")).toBe(true);
    expect(GYM_ROUTINES.every((r) => r.durationMin === 20 && r.equipment === "gym")).toBe(true);
    expect(NO_GYM_ROUTINES.map((r) => r.title)).toEqual([
      "Upper & Core",
      "Lower Body",
      "Full-Body Conditioning",
      "Mobility + Core",
      "Push/Pull Bodyweight",
      "Walk Intervals + Core",
    ]);
  });

  it("rotates cleanly across all 30 days and repeats every 6 days", () => {
    const seenNoGym = new Set<string>();
    const seenGym = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      const { noGym, gym } = bonusWorkoutsForDay(day);
      expect(noGym).toEqual(noGymRoutine(day));
      expect(gym).toEqual(gymRoutine(day));
      expect(noGym).toEqual(noGymRoutine(((day - 1) % NO_GYM_ROUTINES.length) + 1));
      expect(gym).toEqual(gymRoutine(((day - 1) % GYM_ROUTINES.length) + 1));
      seenNoGym.add(noGym.id);
      seenGym.add(gym.id);
    }
    expect(seenNoGym.size).toBe(NO_GYM_ROUTINES.length);
    expect(seenGym.size).toBe(GYM_ROUTINES.length);
    expect(noGymRoutine(1).id).toBe(noGymRoutine(7).id);
    expect(gymRoutine(2).id).toBe(gymRoutine(8).id);
    expect(noGymRoutine(0).id).toBe(noGymRoutine(1).id);
    expect(noGymRoutine(31).id).toBe(noGymRoutine(30).id);
  });
});

describe("bonus workout UI", () => {
  it("opens a bottom sheet from Bonus Workout and keeps four nav tabs", () => {
    const extras = read("components/today/OptionalExtras.tsx");
    const sheet = read("components/today/BonusWorkoutSheet.tsx");
    const nav = read("components/layout/BottomNav.tsx");
    expect(extras).toContain("BonusWorkoutSheet");
    expect(extras).toContain("setWorkoutOpen(true)");
    expect(extras).not.toContain("onClick={toggleWorkout}");
    expect(sheet).toContain("Sheet");
    expect(sheet).toContain("Mark Workout Done");
    expect(sheet).toContain("Undo");
    expect(sheet).toContain("Marked Done");
    expect(sheet).toContain("Walks count");
    expect(sheet).toContain("Skipping extras never breaks your streak");
    expect(sheet).toContain("Start Workout");
    expect(sheet).toContain("Swap");
    expect(sheet).toContain("no-gym circuit");
    expect(sheet).toContain("onToggle(routine)");
    expect(extras).toContain("markWorkoutDone");
    expect(extras).toContain("unmarkWorkout");
    expect(nav).toContain('{ href: "/today", label: "Today"');
    expect(nav).toContain('{ href: "/meals", label: "Meals"');
    expect(nav).toContain('{ href: "/groceries", label: "Groceries"');
    expect(nav).toContain('{ href: "/progress", label: "Progress"');
    expect(nav).not.toMatch(/Workout/);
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
    expect(read("app/progress/page.tsx")).toContain("state.workoutLogs");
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

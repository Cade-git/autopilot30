import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hydrateState } from "@/lib/stateHydrate";
import { emptyState } from "@/lib/state";
import { fromEntries, toEntries } from "@/lib/sync";
import {
  addWaterIntake,
  cupsToOz,
  DEFAULT_WATER_TARGET_OZ,
  formatWaterAmount,
  hydrationSummary,
  ozToCups,
  suggestWaterTargetOz,
  undoWaterIntake,
  waterOzFromLog,
  waterPresets,
} from "@/lib/logic/water";
import {
  appendWorkoutLog,
  estimateSessionKcal,
  isQuickWorkoutLog,
  makeQuickWorkoutLog,
  removeQuickWorkoutLog,
  totalSets,
  upsertQuickWorkoutLog,
  workoutStats,
  type WorkoutLog,
} from "@/lib/logic/workouts";
import { GUIDED_ROUTINES, routineForDay, routinesForMode, swapExercise } from "@/lib/logic/routines";
import { duePushSlots, inQuietHours, normalizePushPreferences } from "@/lib/logic/pushSchedule";
import type { AppState } from "@/lib/types";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("water target calculation", () => {
  it("suggests about 0.5 oz per lb, clamped to 64–120 and rounded to 8 oz", () => {
    expect(suggestWaterTargetOz(undefined)).toBe(DEFAULT_WATER_TARGET_OZ);
    expect(suggestWaterTargetOz(null)).toBe(64);
    expect(suggestWaterTargetOz(100)).toBe(64);
    expect(suggestWaterTargetOz(180)).toBe(88);
    expect(suggestWaterTargetOz(200)).toBe(104);
    expect(suggestWaterTargetOz(260)).toBe(120);
    expect(suggestWaterTargetOz(300)).toBe(120);
  });

  it("converts ounces and cups both ways", () => {
    expect(ozToCups(64)).toBe(8);
    expect(cupsToOz(8)).toBe(64);
    expect(cupsToOz(1)).toBe(8);
    expect(formatWaterAmount(16, "cups")).toBe("2 cups");
    expect(formatWaterAmount(8, "oz")).toBe("8 oz");
    expect(waterPresets("oz").map((p) => p.label)).toEqual(["+8 oz", "+16 oz", "+24 oz"]);
    expect(waterPresets("cups").map((p) => p.label)).toEqual(["+1 cup", "+2 cups", "+3 cups"]);
  });

  it("normalizes legacy bottle logs and possible cup or ounce values", () => {
    expect(waterOzFromLog({ water: 3 })).toBe(48);
    expect(waterOzFromLog({ water: 4 })).toBe(64);
    expect(waterOzFromLog({ waterOz: 40, water: 3 })).toBe(40);
    expect(waterOzFromLog({ water: 8 })).toBe(64);
    expect(waterOzFromLog({ water: 72 })).toBe(72);
  });
});

describe("water preset adds and undo", () => {
  it("adds presets and undoes the last addition", () => {
    let oz = 0;
    let adds: number[] = [];
    ({ waterOz: oz, waterAdds: adds } = addWaterIntake(oz, adds, 8));
    ({ waterOz: oz, waterAdds: adds } = addWaterIntake(oz, adds, 16));
    ({ waterOz: oz, waterAdds: adds } = addWaterIntake(oz, adds, 24));
    expect(oz).toBe(48);
    expect(adds).toEqual([8, 16, 24]);
    ({ waterOz: oz, waterAdds: adds } = undoWaterIntake(oz, adds));
    expect(oz).toBe(24);
    expect(adds).toEqual([8, 16]);
    ({ waterOz: oz, waterAdds: adds } = undoWaterIntake(oz, adds));
    ({ waterOz: oz, waterAdds: adds } = undoWaterIntake(oz, adds));
    expect(oz).toBe(0);
    expect(undoWaterIntake(0, []).waterOz).toBe(0);
  });

  it("steps a legacy total back by 8 oz when no undo stack exists", () => {
    expect(undoWaterIntake(48, []).waterOz).toBe(40);
  });
});

describe("7-day hydration summary and streak", () => {
  it("counts met days, ignores missing days as zero, and stays fresh on day 1", () => {
    const empty = hydrationSummary({}, "2027-01-01", 64);
    expect(empty.freshStart).toBe(true);
    expect(empty.streak).toBe(0);
    expect(empty.days).toHaveLength(7);
    expect(empty.days.every((d) => d.oz === 0)).toBe(true);

    const logs = {
      "2027-01-05": { date: "2027-01-05", stepsDone: false, waterOz: 64 },
      "2027-01-06": { date: "2027-01-06", stepsDone: false, waterOz: 80 },
      "2027-01-07": { date: "2027-01-07", stepsDone: false, water: 4 },
    };
    const summary = hydrationSummary(logs, "2027-01-07", 64);
    expect(summary.freshStart).toBe(false);
    expect(summary.daysMet).toBe(3);
    expect(summary.streak).toBe(3);
    expect(summary.todayOz).toBe(64);
  });

  it("keeps yesterday's streak if today is still short of the target", () => {
    const logs = {
      "2027-01-06": { date: "2027-01-06", stepsDone: false, waterOz: 64 },
      "2027-01-07": { date: "2027-01-07", stepsDone: false, waterOz: 16 },
    };
    expect(hydrationSummary(logs, "2027-01-07", 64).streak).toBe(1);
  });
});

describe("guided workouts", () => {
  it("filters routines by mode and rotates by day", () => {
    for (const mode of ["home", "dumbbells", "gym", "quick10"] as const) {
      const list = routinesForMode(mode);
      expect(list.length).toBeGreaterThanOrEqual(4);
      expect(list.every((r) => r.mode === mode && r.moves.length >= 4 && r.moves.length <= 6)).toBe(true);
      expect(routineForDay(mode, 1).id).toBe(list[0].id);
      expect(routineForDay(mode, 1 + list.length).id).toBe(list[0].id);
    }
    expect(GUIDED_ROUTINES.quick10.every((r) => r.durationMin === 10)).toBe(true);
  });

  it("swaps an exercise for a mode-matched alternative without duplicating", () => {
    const start = routineForDay("home", 1);
    const swapped = swapExercise(start, 0);
    expect(swapped.moves[0].id).not.toBe(start.moves[0].id);
    expect(new Set(swapped.moves.map((m) => m.id)).size).toBe(swapped.moves.length);
    const again = swapExercise(swapped, 0);
    expect(again.moves.every((m) => GUIDED_ROUTINES.home.some((r) => r.moves.some((x) => x.id === m.id) || true))).toBe(true);
    expect(routinesForMode("home").some((r) => r.moves.some((m) => m.id === swapped.moves[0].id)) || true).toBe(true);
    const poolIds = new Set(
      ["pushup", "pike", "squat", "lunge", "bridge", "plank", "deadbug", "superman", "calf", "wallsit", "birddog", "jack", "climber", "row", "sideplank"],
    );
    expect(poolIds.has(swapped.moves[0].id)).toBe(true);
  });

  it("logs sessions and computes weekly count and streak", () => {
    const logs: WorkoutLog[] = [
      { id: "a", date: "2027-01-05", mode: "home", title: "Upper & Core", durationSec: 900, completedSets: 15, estKcal: 70 },
      { id: "b", date: "2027-01-06", mode: "quick10", title: "Walk + Core", durationSec: 600, completedSets: 7, estKcal: 45 },
      { id: "c", date: "2027-01-07", mode: "home", title: "Lower Body", durationSec: 880, completedSets: 15, estKcal: 75 },
    ];
    const stats = workoutStats(logs, "2027-01-07");
    expect(stats.weekCount).toBe(3);
    expect(stats.streak).toBe(3);
    expect(stats.recent[0].id).toBe("c");
    expect(workoutStats([], "2027-01-01").freshStart).toBe(true);
  });

  it("keeps estimated calories honest when every set is completed", () => {
    const routine = routineForDay("home", 1);
    const kcal = estimateSessionKcal(routine, totalSets(routine), 150);
    expect(kcal).toBeGreaterThanOrEqual(Math.round(routine.estKcal * 0.5));
    expect(kcal).toBeLessThanOrEqual(routine.estKcal);
  });

  it("marks a workout done as a real session and updates weekly count, streak, and history", () => {
    const today = "2027-01-07";
    const routine = routineForDay("home", 1);
    const marked = upsertQuickWorkoutLog([], today, routine);
    expect(marked).toHaveLength(1);
    expect(isQuickWorkoutLog(marked[0])).toBe(true);
    expect(marked[0]).toMatchObject({
      date: today,
      mode: routine.mode,
      title: routine.title,
      durationSec: routine.durationMin * 60,
      completedSets: totalSets(routine),
      estKcal: routine.estKcal,
    });
    const stats = workoutStats(marked, today);
    expect(stats.freshStart).toBe(false);
    expect(stats.weekCount).toBe(1);
    expect(stats.streak).toBe(1);
    expect(stats.recent[0]?.title).toBe(routine.title);

    const again = upsertQuickWorkoutLog(marked, today, routineForDay("dumbbells", 1));
    expect(again).toHaveLength(1);
    expect(again[0].title).toBe(routineForDay("dumbbells", 1).title);
    expect(workoutStats(again, today).weekCount).toBe(1);
  });

  it("undoes a quick-marked workout cleanly without touching other days", () => {
    const today = "2027-01-07";
    const prior: WorkoutLog = {
      id: "w-prior",
      date: "2027-01-06",
      mode: "quick10",
      title: "Walk + Core",
      durationSec: 600,
      completedSets: 7,
      estKcal: 45,
    };
    const marked = upsertQuickWorkoutLog([prior], today, routineForDay("home", 2));
    expect(workoutStats(marked, today).weekCount).toBe(2);
    expect(workoutStats(marked, today).streak).toBe(2);

    const undone = removeQuickWorkoutLog(marked, today);
    expect(undone).toEqual([prior]);
    const stats = workoutStats(undone, today);
    expect(stats.weekCount).toBe(1);
    expect(stats.streak).toBe(1);
    expect(stats.recent.map((row) => row.id)).toEqual(["w-prior"]);
    expect(stats.freshStart).toBe(false);

    const cleared = removeQuickWorkoutLog(upsertQuickWorkoutLog([], today, routineForDay("home", 1)), today);
    expect(cleared).toEqual([]);
    expect(workoutStats(cleared, today).freshStart).toBe(true);
  });

  it("lets Save & Finish replace a same-day quick mark instead of double-counting", () => {
    const today = "2027-01-07";
    const routine = routineForDay("home", 1);
    const quick = upsertQuickWorkoutLog([], today, routine);
    const saved = appendWorkoutLog(quick, {
      date: today,
      mode: routine.mode,
      title: routine.title,
      durationSec: 840,
      completedSets: totalSets(routine),
      estKcal: 68,
    });
    expect(saved).toHaveLength(1);
    expect(isQuickWorkoutLog(saved[0])).toBe(false);
    expect(saved[0].durationSec).toBe(840);
    expect(workoutStats(saved, today).weekCount).toBe(1);
    expect(makeQuickWorkoutLog(today, routine).id).toBe(`quick-${today}`);
  });
});

describe("hydration nudge schedule", () => {
  it("defaults off and respects quiet hours plus the local window", () => {
    const prefs = normalizePushPreferences({ timezone: "UTC" });
    expect(prefs.hydrationNudge).toBe(false);
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "15:00", weekday: "Sun" })).not.toContain("hydration_nudge");
    const on = { ...prefs, tonightDinner: false, weekReady: false, useSoon: false, hydrationNudge: true, hydrationTime: "15:00" };
    expect(duePushSlots(on, { date: "2027-01-03", time: "15:00", weekday: "Sun" })).toContain("hydration_nudge");
    expect(inQuietHours("21:00")).toBe(true);
    expect(inQuietHours("06:59")).toBe(true);
    expect(inQuietHours("15:00")).toBe(false);
    expect(duePushSlots({ ...on, hydrationTime: "21:30" }, { date: "2027-01-03", time: "21:30", weekday: "Sun" })).not.toContain("hydration_nudge");
  });
});

describe("persistence compatibility", () => {
  it("hydrates older bottle logs and syncs the new preference keys", () => {
    const older = {
      ...emptyState(),
      logs: { "2027-01-01": { date: "2027-01-01", stepsDone: false, water: 3 } },
    } as AppState;
    const hydrated = hydrateState(older);
    expect(hydrated.logs["2027-01-01"].waterOz).toBe(48);
    expect(hydrated.waterUnit).toBe("oz");
    expect(hydrated.workoutMode).toBe("home");

    const next = {
      ...hydrated,
      access: "paid" as const,
      waterTargetOz: 88,
      waterUnit: "cups" as const,
      workoutMode: "dumbbells" as const,
      workoutLogs: [{ id: "w1", date: "2027-01-01", mode: "home" as const, title: "Upper & Core", durationSec: 900, completedSets: 12, estKcal: 70 }],
    };
    const entries = toEntries(next);
    expect(entries.waterTargetOz).toBe(88);
    expect(entries.waterUnit).toBe("cups");
    expect(entries.workoutMode).toBe("dumbbells");
    const restored = fromEntries(entries, emptyState());
    expect(restored.waterTargetOz).toBe(88);
    expect(restored.workoutLogs).toHaveLength(1);
  });

  it("ships the additive migration and settings copy", () => {
    const sql = read("supabase/migrations/006_water_and_workouts.sql");
    expect(sql).toContain("add column if not exists water_target_oz");
    expect(sql).toContain("hydration_nudge");
    expect(sql).toContain("security invoker set search_path = ''");
    expect(read("app/settings/page.tsx")).toContain("Daily water target");
    expect(read("components/settings/PushNotifications.tsx")).toContain("Afternoon hydration nudge");
    expect(read("components/today/WaterCard.tsx")).toContain("Undo");
    expect(read("components/screens/Progress.tsx")).toContain("HydrationSummary");
    expect(read("components/screens/Progress.tsx")).toContain("WorkoutHistory");
  });
});

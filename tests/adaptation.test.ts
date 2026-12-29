import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyCycleAdaptation, previewCycleAdaptation } from "@/lib/adaptation";
import { calcTargets, CALORIE_FLOOR, lowestCalories } from "@/lib/calc";
import { isCycleComplete } from "@/lib/cycle";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, DailyLog } from "@/lib/types";
import { kgToLb, lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: 165,
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};

function cycleState(today: string, days: number, patch: (state: AppState) => void): AppState {
  const start = addDays(today, -(days - 1));
  const built = applyLocalQuiz(emptyState(), ANSWERS, start);
  if (typeof built === "string") throw new Error("unhealthy");
  const state: AppState = {
    ...built,
    access: "paid",
    favoriteMealIds: ["m01", "m07"],
    cycleNumber: 1,
    cycleStartDate: start,
  };
  patch(state);
  return state;
}

function fillLogs(
  state: AppState,
  today: string,
  opts: { startLb: number; endLb: number; checkIn: boolean; steps: number; weighIns?: boolean },
) {
  const start = state.cycleStartDate;
  const span = Math.max(1, state.plan.filter((day) => day.date <= today).length - 1);
  for (const day of state.plan.filter((d) => d.date <= today)) {
    const t = span === 0 ? 1 : (day.dayNumber - 1) / span;
    const lb = opts.startLb + (opts.endLb - opts.startLb) * t;
    const log: DailyLog = {
      date: day.date,
      steps: opts.steps,
      stepsDone: opts.steps >= state.targets!.stepTarget,
      weightKg: opts.weighIns === false ? undefined : lbToKg(lb),
    };
    state.logs[day.date] = log;
    if (opts.checkIn) {
      day.meals = day.meals.map((meal) => ({ ...meal, eaten: true }));
    }
  }
}

describe("cycle progress analysis", () => {
  it("reads weight change, check-in rate, steps, favorites, and custom recipes", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 176, checkIn: true, steps: 8500 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.progress.checkInPct).toBe(100);
    expect(preview.progress.weightChangeLb).toBeLessThan(-3);
    expect(preview.progress.lbPerWeek).toBeGreaterThan(0.5);
    expect(preview.progress.favoriteMealIds).toEqual(["m01", "m07"]);
    expect(preview.summary).toMatch(/checked in/i);
    expect(isCycleComplete(state, today)).toBe(true);
    expect(isCycleComplete(state, "2027-01-12")).toBe(false);
  });
});

describe("smart goal adaptation", () => {
  it("cuts up to 150 kcal and bumps steps on a high-adherence plateau, but never past the pace caps", () => {
    const today = "2027-01-30";
    // A gentle pace leaves room for a cut.
    const roomy = cycleState(today, 30, (s) => {
      s.profile = { ...s.profile!, pace: "gentle" };
      s.targets = calcTargets(s.profile);
    });
    fillLogs(roomy, today, { startLb: 180, endLb: 179.4, checkIn: true, steps: 9000 });
    const cut = previewCycleAdaptation(roomy, today)!;
    expect(cut.calorieDecision).toBe("plateau_cut");
    expect(cut.calorieDelta).toBeLessThan(0);
    expect(cut.calorieDelta).toBeGreaterThanOrEqual(-150);
    // Already as low as the caps allow: food stays, walking goes up.
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 179.4, checkIn: true, steps: 9000 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.after.calorieTarget).toBe(lowestCalories(preview.nextProfile));
    expect(preview.after.calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
    expect(preview.calorieDelta).toBeLessThanOrEqual(0);
    expect(preview.summary).toContain("already as low as we take them");
    for (const p of [cut, preview]) {
      expect(p.stepDecision).toBe("raise");
      expect(p.stepDelta).toBeGreaterThanOrEqual(500);
      expect(p.stepDelta).toBeLessThanOrEqual(1000);
    }
  });

  it("holds calories on a healthy 0.5–2.0 lb/week pace", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 175.5, checkIn: true, steps: 8200 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.progress.lbPerWeek).toBeGreaterThanOrEqual(0.5);
    expect(preview.progress.lbPerWeek).toBeLessThanOrEqual(2);
    expect(preview.calorieDecision).toBe("on_pace");
    expect(Math.abs(preview.calorieDelta)).toBeLessThanOrEqual(80);
  });

  it("adds 100 kcal after losing faster than 2 lb/week", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 170, checkIn: true, steps: 8200 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.progress.lbPerWeek).toBeGreaterThan(2);
    expect(preview.calorieDecision).toBe("rapid_relief");
    expect(preview.after.calorieTarget).toBe(state.targets!.calorieTarget + 100);
  });

  it("switches to maintenance calories when goal weight is reached", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, (s) => {
      s.profile = { ...s.profile!, goalWeightKg: lbToKg(176) };
    });
    fillLogs(state, today, { startLb: 180, endLb: 175.8, checkIn: true, steps: 8200 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.progress.goalReached).toBe(true);
    expect(preview.calorieDecision).toBe("maintenance");
    const maintenance = calcTargets({ ...preview.nextProfile, startWeightKg: preview.nextProfile.startWeightKg, goalWeightKg: preview.nextProfile.startWeightKg });
    expect(preview.after.calorieTarget).toBe(maintenance.calorieTarget);
  });

  it("steps the daily target down when step adherence is low", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 176, checkIn: false, steps: 2500 });
    const preview = previewCycleAdaptation(state, today)!;
    expect(preview.stepDecision).toBe("lower");
    expect(preview.stepDelta).toBeLessThanOrEqual(-500);
    expect(preview.stepDelta).toBeGreaterThanOrEqual(-1000);
    expect(preview.after.stepTarget).toBeGreaterThanOrEqual(6000);
  });

  it("recalculates the 0.85 g/lb protein floor with the 1e-9 rounding epsilon", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 170, checkIn: true, steps: 8200 });
    const preview = previewCycleAdaptation(state, today)!;
    const expected = calcTargets({
      ...ANSWERS,
      startWeightKg: lbToKg(170),
      goalWeightKg: lbToKg(155),
    }).proteinFloorG;
    expect(preview.after.proteinFloorG).toBe(expected);
    const referenceLb = Math.min(kgToLb(lbToKg(155)), kgToLb(lbToKg(170)));
    const rounded = Math.round((Math.min(210, Math.max(90, 0.85 * referenceLb)) + 1e-9) / 5) * 5;
    expect(preview.after.proteinFloorG).toBe(rounded);
  });
});

describe("cycle N to N+1 persistence", () => {
  it("increments the cycle, writes a new start date, and keeps older saves valid", () => {
    const today = "2027-01-30";
    const state = cycleState(today, 30, () => {});
    fillLogs(state, today, { startLb: 180, endLb: 176, checkIn: true, steps: 8200 });
    const next = applyCycleAdaptation(state, today)!;
    expect(next.cycleNumber).toBe(2);
    expect(next.cycleStartDate).toBe(today);
    expect(next.profile?.startDate).toBe(today);
    expect(next.plan).toHaveLength(30);
    expect(next.plan[0].date).toBe(today);
    expect(isAppState(next)).toBe(true);

    const older = { ...emptyState(), ...state } as Record<string, unknown>;
    delete older.cycleNumber;
    delete older.cycleStartDate;
    expect(isAppState(older)).toBe(true);
    const hydrated = hydrateState(older as unknown as AppState);
    expect(hydrated.cycleNumber).toBe(1);
    expect(hydrated.cycleStartDate).toBe(state.profile!.startDate);

    const entries = toEntries(next);
    expect(entries.cycleNumber).toBe(2);
    expect(entries.cycleStartDate).toBe(today);
    const restored = fromEntries(entries, emptyState());
    expect(restored.cycleNumber).toBe(2);
    expect(restored.cycleStartDate).toBe(today);
  });

  it("tells people about new targets on Today, and keeps the early review in Settings", () => {
    expect(read("app/today/page.tsx")).toContain("NewTargetsCard");
    expect(read("app/settings/page.tsx")).toContain("Review & Adapt Next Month");
    expect(read("components/plan/CycleAdaptSheet.tsx")).toContain("Month Complete — Your Next 30-Day Plan");
    expect(read("components/plan/CycleAdaptSheet.tsx")).toContain("Start Month");
    expect(read("supabase/migrations/005_cycle_adaptation.sql")).toContain("cycle_number");
    expect(read("supabase/migrations/005_cycle_adaptation.sql")).toContain("security invoker set search_path = ''");
    expect(read("supabase/migrations/005_cycle_adaptation.sql")).toContain("if not exists");
  });
});

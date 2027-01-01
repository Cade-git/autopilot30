import { describe, expect, it } from "vitest";
import { previewCycleAdaptation } from "@/lib/adaptation";
import { calcTargets, proteinFloorFromLb, PROTEIN_BAND_MAX } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, buildPersonalizedPlan } from "@/lib/demoPlan";
import { buildGroceryList } from "@/lib/groceries";
import { mealAllowedByPrefs, mealMatchesDislike } from "@/lib/logic/foodPrefs";
import { routineForDay } from "@/lib/logic/routines";
import { getMeal, listSwapOptions } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import type { AppState, DailyLog, UserProfile } from "@/lib/types";
import { inToCm, kgToLb, lbToKg } from "@/lib/units";

const TODAY = "2027-01-01";

const PROFILE_A: UserProfile = {
  id: "profile-a",
  units: "imperial",
  sex: "female",
  age: 30,
  heightCm: inToCm(63),
  startWeightKg: lbToKg(120),
  goalWeightKg: lbToKg(110),
  activityLevel: "sedentary",
  dietPreference: "everything",
  mealsPerDay: 3,
  startDate: TODAY,
  createdAt: "2027-01-01T00:00:00.000Z",
};

const PROFILE_B: UserProfile = {
  id: "profile-b",
  units: "imperial",
  sex: "male",
  age: 40,
  heightCm: inToCm(73),
  startWeightKg: lbToKg(260),
  goalWeightKg: lbToKg(210),
  activityLevel: "moderate",
  dietPreference: "vegetarian",
  mealsPerDay: 3,
  startDate: TODAY,
  createdAt: "2027-01-01T00:00:00.000Z",
};

function planFor(profile: UserProfile, prefs: { foodDislikes?: string[]; foodLikes?: string[]; workoutMode?: "home" | "gym" }) {
  const { targets, plan } = buildPersonalizedPlan(profile, prefs);
  const meals = plan.flatMap((day) => day.meals.map((meal) => getMeal(meal.mealId)));
  const groceries = [0, 1, 2, 3, 4].flatMap((week) => buildGroceryList(plan, week, {}, () => targets.calorieTarget));
  return { targets, plan, meals, groceries, workout: routineForDay(prefs.workoutMode ?? "home", 1) };
}

describe("quiz answers drive the plan", () => {
  it("builds different full plans for Profile A and Profile B", () => {
    const a = planFor(PROFILE_A, { foodDislikes: ["chicken"], workoutMode: "home" });
    const b = planFor(PROFILE_B, { workoutMode: "gym" });

    expect(a.targets.calorieTarget).not.toBe(b.targets.calorieTarget);
    expect(a.targets.proteinFloorG).not.toBe(b.targets.proteinFloorG);
    expect(a.targets.stepTarget).not.toBe(b.targets.stepTarget);
    expect(a.targets.calorieTarget).toBeGreaterThanOrEqual(1350);
    expect(b.targets.calorieTarget).toBeGreaterThanOrEqual(1600);

    const aRef = Math.min(kgToLb(PROFILE_A.goalWeightKg), kgToLb(PROFILE_A.startWeightKg));
    const bRef = Math.min(kgToLb(PROFILE_B.goalWeightKg), kgToLb(PROFILE_B.startWeightKg));
    expect(a.targets.proteinFloorG / aRef).toBeGreaterThanOrEqual(0.8);
    expect(a.targets.proteinFloorG / aRef).toBeLessThanOrEqual(1.2);
    expect(b.targets.proteinFloorG / bRef).toBeGreaterThanOrEqual(0.8);
    expect(b.targets.proteinFloorG / bRef).toBeLessThanOrEqual(1.2);

    expect(a.meals.every((meal) => !mealMatchesDislike(meal, "chicken"))).toBe(true);
    expect(a.groceries.every((item) => !/chicken/i.test(item.name))).toBe(true);
    expect(b.meals.every((meal) => meal.tags.includes("vegetarian"))).toBe(true);
    expect(b.groceries.every((item) => item.aisle !== "meat_deli")).toBe(true);

    const aMealIds = new Set(a.meals.map((meal) => meal.id));
    const bMealIds = new Set(b.meals.map((meal) => meal.id));
    expect([...aMealIds].some((id) => !bMealIds.has(id))).toBe(true);

    expect(a.workout.mode).toBe("home");
    expect(b.workout.mode).toBe("gym");
    expect(a.workout.id).not.toBe(b.workout.id);
    expect(a.targets.stepTarget).toBe(6500);
    expect(b.targets.stepTarget).toBe(10000);

    for (const day of a.plan) {
      for (const swap of listSwapOptions(day, "lunch", PROFILE_A, undefined, { foodDislikes: ["chicken"] })) expect(mealAllowedByPrefs(swap, ["chicken"])).toBe(true);
    }
  });

  it("keeps Mifflin-St Jeor floors and the approved protein formula inside the safe band", () => {
    const female = calcTargets({ sex: "female", age: 50, heightCm: inToCm(62), startWeightKg: lbToKg(150), goalWeightKg: lbToKg(135), activityLevel: "sedentary" });
    const male = calcTargets({ sex: "male", age: 70, heightCm: 165, startWeightKg: 60, goalWeightKg: 58, activityLevel: "sedentary" });
    expect(female.calorieTarget).toBe(1350);
    expect(male.calorieTarget).toBe(1600);
    expect(proteinFloorFromLb(70) / 70).toBeLessThanOrEqual(PROTEIN_BAND_MAX);
    expect(proteinFloorFromLb(110)).toBe(95);
    expect(proteinFloorFromLb(280)).toBe(210);
  });

  it("adapts the next month from logged weights and adherence, not defaults", () => {
    const start = "2027-01-01";
    const today = "2027-01-30";
    const built = applyLocalQuiz(emptyState(), PROFILE_A, start, false, PROFILE_A.id, { foodDislikes: ["chicken"], workoutMode: "home" });
    if (typeof built === "string") throw new Error("unhealthy");
    const withLogs = (endLb: number, checkIn: boolean): AppState => {
      const state: AppState = { ...built, access: "paid", cycleStartDate: start, logs: {} };
      for (const day of state.plan) {
        const t = (day.dayNumber - 1) / 29;
        const log: DailyLog = {
          date: day.date,
          steps: 7000,
          stepsDone: true,
          weightKg: lbToKg(120 + (endLb - 120) * t),
        };
        state.logs[day.date] = log;
        if (checkIn) day.meals = day.meals.map((meal) => ({ ...meal, eaten: true }));
      }
      return state;
    };

    const plateau = previewCycleAdaptation(withLogs(119.4, true), today)!;
    const losing = previewCycleAdaptation(withLogs(114, true), today)!;
    const blank = previewCycleAdaptation({ ...built, access: "paid", cycleStartDate: start, logs: {} }, today)!;

    expect(plateau.progress.latestWeightKg).not.toBeNull();
    expect(plateau.progress.checkInPct).toBe(100);
    expect(plateau.calorieDecision).toBe("plateau_cut");
    expect(losing.calorieDecision).toBe("on_pace");
    expect(blank.progress.latestWeightKg).toBeNull();
    expect(blank.calorieDecision).toBe("hold");
    expect(plateau.calorieDecision).not.toBe(losing.calorieDecision);
    expect(addDays(start, 29)).toBe(today);
  });
});

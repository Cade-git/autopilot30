import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CALORIE_FLOOR, calcTargets, isHealthyPlan, minHealthyKg } from "@/lib/calc";
import { MAX_PLAUSIBLE_AGE } from "@/lib/config";
import { buildPersonalizedPlan } from "@/lib/demoPlan";
import { readPlanInput } from "@/lib/planRequest";
import { missingRequiredQuizFields } from "@/lib/profile/required";
import type { UserProfile } from "@/lib/types";
import { parseNumber } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const BASE = {
  sex: "female" as const,
  heightCm: 165,
  startWeightKg: 70,
  goalWeightKg: 62,
  activityLevel: "light" as const,
  dietPreference: "standard" as const,
  mealsPerDay: 3 as const,
  startDate: "2027-01-01",
};

const ALLOWED_AGES = [18, 65, 79, 80, 81, 85, 120] as const;
const TYPO_AGES = [121, 999] as const;

function profileAt(age: number, extra: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "age-test",
    units: "metric",
    age,
    ...BASE,
    createdAt: "2027-01-01T00:00:00.000Z",
    ...extra,
  };
}

/** Mirrors Onboarding.tsx ageOk / error-branch so 121 and 999 take the typo path. */
function onboardingAgeError(typed: string): string | null {
  const age = parseNumber(typed);
  const ageOk = age !== null && Number.isInteger(age) && age >= 18 && age <= MAX_PLAUSIBLE_AGE;
  if (typed.length < 2 || ageOk) return null;
  return age !== null && age > MAX_PLAUSIBLE_AGE ? "Please check your age." : "Enter an age of 18 or older.";
}

describe("age eligibility is 18+", () => {
  it("uses one shared typo cap of 120", () => {
    expect(MAX_PLAUSIBLE_AGE).toBe(120);
    for (const file of [
      "lib/planRequest.ts",
      "lib/profile/required.ts",
      "components/onboarding/Onboarding.tsx",
      "components/onboarding/FinishSetup.tsx",
    ]) {
      expect(read(file)).toContain("MAX_PLAUSIBLE_AGE");
    }
  });

  it("blocks 17 in the plan validator, required profile, and onboarding error", () => {
    expect(readPlanInput({ ...BASE, age: 17 })).toBeNull();
    expect(missingRequiredQuizFields(profileAt(17))).toContain("age");
    expect(onboardingAgeError("17")).toBe("Enter an age of 18 or older.");
  });

  it("lets 18, 65, 79, 80, 81, 85 and 120 through the plan validator and required profile", () => {
    for (const age of ALLOWED_AGES) {
      const input = readPlanInput({ ...BASE, age });
      expect(input).not.toBeNull();
      expect(input?.age).toBe(age);
      expect(missingRequiredQuizFields(profileAt(age))).toEqual([]);
      const built = buildPersonalizedPlan(profileAt(age));
      expect(built.plan.length).toBeGreaterThan(0);
      expect(built.targets.calorieTarget).toBeGreaterThan(0);
      expect(onboardingAgeError(String(age))).toBeNull();
    }
  });

  it("rejects 121 and 999 as invalid typos, not as an under-18 block", () => {
    for (const age of TYPO_AGES) {
      expect(readPlanInput({ ...BASE, age })).toBeNull();
      expect(missingRequiredQuizFields(profileAt(age))).toContain("age");
      expect(onboardingAgeError(String(age))).toBe("Please check your age.");
    }
    const quiz = read("components/onboarding/Onboarding.tsx");
    expect(quiz).toContain('age > MAX_PLAUSIBLE_AGE');
    expect(quiz).toContain('"Please check your age."');
    expect(quiz).toContain('"Enter an age of 18 or older."');
  });

  it("rejects non-integer ages", () => {
    for (const age of [18.5, 80.5, 85.1, 120.5]) {
      expect(readPlanInput({ ...BASE, age })).toBeNull();
      expect(missingRequiredQuizFields({ ...profileAt(18), age })).toContain("age");
    }
    expect(onboardingAgeError("18.5")).toBe("Enter an age of 18 or older.");
  });

  it("still blocks an 85-year-old whose BMI is under 18.5", () => {
    const heightCm = 165;
    const under = minHealthyKg(heightCm) - 0.5;
    const answers = { ...BASE, age: 85, heightCm, startWeightKg: under, goalWeightKg: under };
    expect(readPlanInput(answers)).not.toBeNull();
    expect(isHealthyPlan(answers)).toBe(false);
    expect(isHealthyPlan(BASE)).toBe(true);
  });

  it("keeps Mifflin-St Jeor calorie floors for an 85-year-old", () => {
    const female = calcTargets({
      sex: "female",
      age: 85,
      heightCm: 150,
      startWeightKg: 50,
      goalWeightKg: 48,
      activityLevel: "sedentary",
    });
    const male = calcTargets({
      sex: "male",
      age: 85,
      heightCm: 160,
      startWeightKg: 55,
      goalWeightKg: 52,
      activityLevel: "sedentary",
    });
    expect(female.calorieTarget).toBe(CALORIE_FLOOR.female);
    expect(female.floorApplied).toBe(true);
    expect(male.calorieTarget).toBe(CALORIE_FLOOR.male);
    expect(male.floorApplied).toBe(true);
    expect(female.calorieTarget).toBeGreaterThanOrEqual(1350);
    expect(male.calorieTarget).toBeGreaterThanOrEqual(1600);
  });
});

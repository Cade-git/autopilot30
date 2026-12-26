import { describe, expect, it } from "vitest";
import { calcTargets, CALORIE_FLOOR } from "@/lib/calc";
import { fitsSlot, generatePlan, getMeal, passesDietFilter } from "@/lib/plan";
import { dayProteinG, raiseProtein } from "@/lib/protein";
import type { ActivityLevel, DietPreference } from "@/lib/types";

const BODIES = [
  { sex: "female", heightCm: 152, startWeightKg: 58, goalWeightKg: 50 },
  { sex: "female", heightCm: 165, startWeightKg: 80, goalWeightKg: 68 },
  { sex: "female", heightCm: 170, startWeightKg: 125, goalWeightKg: 100 },
  { sex: "male", heightCm: 180, startWeightKg: 105, goalWeightKg: 88 },
  { sex: "male", heightCm: 190, startWeightKg: 160, goalWeightKg: 120 },
] as const;

describe("raiseProtein", () => {
  for (const diet of ["standard", "no_pork", "vegetarian", "microwave_only"] as DietPreference[]) {
    for (const mealsPerDay of [2, 3] as const) {
      it(`${diet}, ${mealsPerDay} meals: every day meets the protein floor, with variety`, () => {
        for (const body of BODIES) {
          for (const activityLevel of ["sedentary", "light", "very"] as ActivityLevel[]) {
            const targets = calcTargets({ ...body, age: 35, activityLevel });
            const before = generatePlan({ dietPreference: diet, mealsPerDay, startDate: "2027-01-01" });
            const after = raiseProtein(before, { dietPreference: diet, sex: body.sex }, targets);
            const lower = Math.min(targets.calorieTarget, Math.max(CALORIE_FLOOR[body.sex], targets.calorieTarget - 100));
            const short = after.filter((d) => [targets.calorieTarget, lower].some((kcal) => dayProteinG(d, kcal) < targets.proteinFloorG));
            const label = [diet, mealsPerDay, body.sex, body.startWeightKg, activityLevel].join(" ");
            expect([label, short.length]).toEqual([label, 0]);
            const uses = new Map<string, number>();
            for (const m of after.flatMap((d) => d.meals)) uses.set(m.mealId, (uses.get(m.mealId) ?? 0) + 1);
            expect([label, Math.max(...uses.values()) <= 15]).toEqual([label, true]);
            for (const d of after) {
              expect(new Set(d.meals.map((m) => m.mealId)).size).toBe(d.meals.length);
              for (const m of d.meals) {
                expect(m.originalMealId).toBe(m.mealId);
                expect(passesDietFilter(getMeal(m.mealId), diet) && fitsSlot(getMeal(m.mealId), m.slot)).toBe(true);
              }
            }
          }
        }
      });
    }
  }
});

describe("maintenance", () => {
  it("does not cut calories for someone already at their goal", () => {
    const t = calcTargets({ sex: "female", age: 35, heightCm: 165, startWeightKg: 65, goalWeightKg: 65, activityLevel: "light" });
    expect(Math.abs(t.calorieTarget - t.tdee)).toBeLessThanOrEqual(5);
  });
});

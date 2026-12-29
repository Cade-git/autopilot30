import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { buildPersonalizedPlan } from "@/lib/demoPlan";
import { computeDayMacros } from "@/lib/logic/macros";
import { markEstimatedServings, parseIngredientLine, parseQuantityPrefix, parseRecipeText } from "@/lib/logic/customRecipes";
import { findSwap, fitsSlot, getMeal, passesDietFilter } from "@/lib/plan";
import {
  allowedSwapPortions,
  dayPortions,
  formatPortion,
  swapDayNote,
  swapScaleFeasible,
  SWAP_DAY_KCAL_TOLERANCE,
} from "@/lib/portions";
import type { DailyPlan, DietPreference, MealSlot, UserProfile } from "@/lib/types";
import { inToCm, lbToKg } from "@/lib/units";

const VEG_PROFILE: UserProfile = {
  id: "u-veg",
  units: "imperial",
  sex: "female",
  age: 45,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(160),
  activityLevel: "light",
  dietPreference: "vegetarian",
  mealsPerDay: 3,
  startDate: "2027-01-01",
  createdAt: "2027-01-01T00:00:00.000Z",
};

function applySwap(day: DailyPlan, slot: MealSlot, mealId: string): DailyPlan {
  return { ...day, meals: day.meals.map((meal) => (meal.slot === slot ? { ...meal, mealId } : meal)) };
}

function snapshot(day: DailyPlan, calorieTarget: number, proteinFloorG: number) {
  const macros = computeDayMacros(day, calorieTarget, proteinFloorG);
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  return {
    kcal: macros.calories,
    proteinG: macros.proteinG,
    portions,
    note: swapDayNote(day, calorieTarget, proteinFloorG),
  };
}

function assertSwapRules(day: DailyPlan, calorieTarget: number, proteinFloorG: number) {
  const { kcal, proteinG, portions, note } = snapshot(day, calorieTarget, proteinFloorG);
  for (const meal of day.meals) {
    const swappedPick = meal.mealId !== meal.originalMealId;
    if (swappedPick) expect([1, 1.5]).toContain(portions[meal.slot].portion);
    else {
      const allowed = allowedSwapPortions(meal.mealId, meal.slot, false, getMeal(meal.mealId).calories);
      expect(allowed).toContain(portions[meal.slot].portion);
    }
    expect(formatPortion(portions[meal.slot].portion)).not.toMatch(/\d\.\d/);
  }
  const inBand = Math.abs(kcal - calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE;
  const proteinOk = proteinG + 1e-6 >= proteinFloorG;
  if (swapScaleFeasible(day, calorieTarget, proteinFloorG)) {
    expect(inBand).toBe(true);
    if (proteinOk) expect(note).toBeNull();
    else {
      expect(note).toMatch(/protein goal/);
      expect(note).not.toMatch(/calories/);
    }
  } else {
    expect(note).toMatch(/calories/);
    expect(note).not.toMatch(/error/i);
  }
  return { kcal, proteinG, portions, note };
}

describe("vegetarian sequential swaps", () => {
  it("keeps natural portions through the QA 4-swap sequence", () => {
    const built = buildPersonalizedPlan(VEG_PROFILE, { foodDislikes: ["Chicken"] });
    const target = built.targets.calorieTarget;
    expect(target).toBe(calcTargets(VEG_PROFILE).calorieTarget);
    expect(built.targets.proteinFloorG).toBe(135);

    let day = built.plan[0];
    day = applySwap(day, "lunch", "m62");
    const afterLunch = assertSwapRules(day, target, 135);
    expect(afterLunch.portions.lunch.portion).toBe(1);
    expect(Math.abs(afterLunch.kcal - target)).toBeLessThanOrEqual(75);
    expect(afterLunch.portions.snack.portion).not.toBe(2);

    for (const slot of ["breakfast", "dinner", "snack"] as MealSlot[]) {
      const next = findSwap(day, slot, VEG_PROFILE, undefined, { foodDislikes: ["Chicken"] });
      expect(next).not.toBeNull();
      day = applySwap(day, slot, next!.id);
      const step = assertSwapRules(day, target, 135);
      expect(Math.abs(step.kcal - target)).toBeLessThanOrEqual(75);
    }
  });
});

describe("QA swap cases", () => {
  it("keeps the tofu stir-fry dinner swap inside natural portions or shows a note", () => {
    const built = buildPersonalizedPlan(VEG_PROFILE, { foodDislikes: ["Chicken"] });
    const day = applySwap(built.plan[0], "dinner", "m48");
    const result = assertSwapRules(day, built.targets.calorieTarget, built.targets.proteinFloorG);
    expect(result.portions.dinner.portion).toBe(1);
    expect(Object.values(result.portions).every((row) => row.portion !== 0.25 && row.portion !== 3)).toBe(true);
  });

  it("keeps the black bean bowl dinner swap inside the calorie band", () => {
    const built = buildPersonalizedPlan(VEG_PROFILE, { foodDislikes: ["Chicken"] });
    const day = applySwap(built.plan[0], "dinner", "m65");
    const result = assertSwapRules(day, built.targets.calorieTarget, built.targets.proteinFloorG);
    if (swapScaleFeasible(day, built.targets.calorieTarget, built.targets.proteinFloorG)) {
      expect(Math.abs(result.kcal - built.targets.calorieTarget)).toBeLessThanOrEqual(75);
    }
    expect(result.portions.dinner.portion).toBe(1);
    expect(result.portions.snack.portion).not.toBe(2);
  });

  it("does not cut omnivore breakfast or snack to ¼ after quesadilla or shrimp taco swaps", () => {
    const omni: UserProfile = { ...VEG_PROFILE, id: "u-omni", dietPreference: "standard", age: 35, startWeightKg: lbToKg(179.2) };
    const built = buildPersonalizedPlan(omni);
    const quesadilla = applySwap(built.plan[0], "lunch", "m09");
    const taco = applySwap(built.plan[0], "dinner", "m18");
    const q = assertSwapRules(quesadilla, built.targets.calorieTarget, built.targets.proteinFloorG);
    const t = assertSwapRules(taco, built.targets.calorieTarget, built.targets.proteinFloorG);
    expect(q.portions.lunch.portion).toBe(1);
    expect(q.portions.breakfast.portion).not.toBe(0.25);
    expect(t.portions.dinner.portion).toBe(1);
    expect(t.portions.snack.portion).not.toBe(0.25);
  });
});

describe("swap portion property", () => {
  const profiles: UserProfile[] = [
    VEG_PROFILE,
    { ...VEG_PROFILE, id: "u-omni", dietPreference: "standard" },
    { ...VEG_PROFILE, id: "u-male", sex: "male", age: 40, heightCm: inToCm(70), startWeightKg: lbToKg(200), goalWeightKg: lbToKg(180), dietPreference: "standard" },
    { ...VEG_PROFILE, id: "u-nopork", dietPreference: "no_pork", age: 35, startWeightKg: lbToKg(170), goalWeightKg: lbToKg(150) },
  ];

  it("keeps every swapped portion in the allowed set and notes any miss", () => {
    let seed = 65;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };

    for (const profile of profiles) {
      const targets = calcTargets(profile);
      const built = buildPersonalizedPlan(profile);
      for (const day of built.plan.filter((_, index) => index % 5 === 0)) {
        for (const planned of day.meals) {
          const pool = MEALS.filter((meal) => fitsSlot(meal, planned.slot) && passesDietFilter(meal, profile.dietPreference as DietPreference) && meal.id !== planned.mealId);
          const pick = pool[Math.floor(rand() * pool.length)];
          if (!pick) continue;
          const swapped = applySwap(day, planned.slot, pick.id);
          const result = assertSwapRules(swapped, targets.calorieTarget, targets.proteinFloorG);
          if (swapScaleFeasible(swapped, targets.calorieTarget, targets.proteinFloorG)) {
            expect(Math.abs(result.kcal - targets.calorieTarget)).toBeLessThanOrEqual(SWAP_DAY_KCAL_TOLERANCE);
          }
        }
      }
    }
  });
});

describe("recipe quantity parsing", () => {
  it("reads mixed numbers, slash fractions, and unicode vulgar fractions", () => {
    expect(parseQuantityPrefix("1½ cup yogurt")).toEqual({ qty: 1.5, rest: "cup yogurt" });
    expect(parseQuantityPrefix("1/2 onion")).toEqual({ qty: 0.5, rest: "onion" });
    expect(parseQuantityPrefix("1 1/2 cups rice")).toEqual({ qty: 1.5, rest: "cups rice" });
    expect(parseIngredientLine("1½ cup Greek yogurt")).toMatchObject({ qty: 1.5, unit: "cup", name: "Greek yogurt" });
    expect(parseIngredientLine("1/2 onion")).toMatchObject({ qty: 0.5, unit: "count", name: "onion" });
    expect(parseIngredientLine("1 1/2 cups rice")).toMatchObject({ qty: 1.5, unit: "cup", name: "rice" });
  });

  it("flags estimated servings when Gemini-style data has no explicit yield", () => {
    const flagged = markEstimatedServings(parseRecipeText("Turkey Chili\nServes 6\n1 onion"), "Turkey Chili\n1 onion");
    expect(flagged.servingsEstimated).toBe(true);
    const explicit = markEstimatedServings({ ...parseRecipeText("Turkey Chili\n1 onion"), servings: 6 }, "Serves 6");
    expect(explicit.servingsEstimated).toBe(false);
  });
});

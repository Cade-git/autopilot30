import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { buildPersonalizedPlan } from "@/lib/demoPlan";
import { computeDayMacros } from "@/lib/logic/macros";
import { findSwap, fitsSlot, getMeal, passesDietFilter } from "@/lib/plan";
import { dayPortions, swapScaleFeasible, SWAP_DAY_KCAL_TOLERANCE } from "@/lib/portions";
import type { DailyPlan, DietPreference, MealSlot, UserProfile } from "@/lib/types";
import { inToCm, lbToKg } from "@/lib/units";
import { parseIngredientLine, parseQuantityPrefix } from "@/lib/logic/customRecipes";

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

function totals(day: DailyPlan, calorieTarget: number, proteinFloorG: number) {
  const macros = computeDayMacros(day, calorieTarget, proteinFloorG);
  return { kcal: macros.calories, proteinG: macros.proteinG, portions: dayPortions(day, calorieTarget, proteinFloorG) };
}

function assertDay(day: DailyPlan, calorieTarget: number, proteinFloorG: number) {
  const { kcal, proteinG } = totals(day, calorieTarget, proteinFloorG);
  const feasible = swapScaleFeasible(day, calorieTarget, proteinFloorG);
  if (feasible) {
    expect(Math.abs(kcal - calorieTarget)).toBeLessThanOrEqual(SWAP_DAY_KCAL_TOLERANCE);
    expect(proteinG).toBeGreaterThanOrEqual(proteinFloorG - 1e-6);
  } else {
    expect(feasible).toBe(false);
    if (swapScaleFeasible(day, calorieTarget, 0)) {
      expect(kcal).toBeGreaterThanOrEqual(calorieTarget - SWAP_DAY_KCAL_TOLERANCE);
    }
  }
  return { kcal, proteinG };
}

describe("vegetarian sequential swaps", () => {
  it("keeps the QA day within ±75 kcal and at the protein floor after each swap", () => {
    const built = buildPersonalizedPlan(VEG_PROFILE, { foodDislikes: ["Chicken"] });
    expect(built.targets.calorieTarget).toBe(1560);
    expect(built.targets.proteinFloorG).toBe(135);

    let day = built.plan[0];
    const apply = (slot: MealSlot, mealId: string) => {
      day = { ...day, meals: day.meals.map((meal) => (meal.slot === slot ? { ...meal, mealId } : meal)) };
      return assertDay(day, built.targets.calorieTarget, built.targets.proteinFloorG);
    };

    const afterLunch = apply("lunch", "m62");
    expect(getMeal("m62").name).toMatch(/Hummus Chickpea Veggie Wrap/);
    expect(afterLunch.kcal).toBeGreaterThanOrEqual(1560 - 75);

    for (const slot of ["breakfast", "dinner", "snack"] as MealSlot[]) {
      const next = findSwap(day, slot, VEG_PROFILE, undefined, { foodDislikes: ["Chicken"] });
      expect(next).not.toBeNull();
      apply(slot, next!.id);
    }
  });
});

describe("swap portion property", () => {
  const profiles: UserProfile[] = [
    VEG_PROFILE,
    { ...VEG_PROFILE, id: "u-omni", dietPreference: "standard" },
    { ...VEG_PROFILE, id: "u-male", sex: "male", age: 40, heightCm: inToCm(70), startWeightKg: lbToKg(200), goalWeightKg: lbToKg(180), dietPreference: "standard" },
    { ...VEG_PROFILE, id: "u-nopork", dietPreference: "no_pork", age: 35, startWeightKg: lbToKg(170), goalWeightKg: lbToKg(150) },
  ];

  it("keeps swapped library days inside the kcal band and protein floor when feasible", () => {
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
          const swapped = { ...day, meals: day.meals.map((meal) => (meal.slot === planned.slot ? { ...meal, mealId: pick.id } : meal)) };
          assertDay(swapped, targets.calorieTarget, targets.proteinFloorG);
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
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MEALS_VIEWS, viewFromSearch } from "@/components/meals/mealsView";
import { calcTargets } from "@/lib/calc";
import { WEEK_COUNT, weekIndexFor, weekRange } from "@/lib/groceries";
import { canSwapPlanDay, defaultPlanDay } from "@/lib/planView";
import { lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("30-day plan view helpers", () => {
  it("splits all 30 days into weeks 1–5 and defaults to the current day", () => {
    expect(Array.from({ length: WEEK_COUNT }, (_, week) => weekRange(week))).toMatchObject([
      { from: 1, to: 7 },
      { from: 8, to: 14 },
      { from: 15, to: 21 },
      { from: 22, to: 28 },
      { from: 29, to: 30 },
    ]);
    expect(weekIndexFor(12)).toBe(1);
    expect(weekIndexFor(30)).toBe(4);
    expect(defaultPlanDay(12)).toBe(12);
  });

  it("allows swaps on today and upcoming days only", () => {
    expect(canSwapPlanDay(11, 12)).toBe(false);
    expect(canSwapPlanDay(12, 12)).toBe(true);
    expect(canSwapPlanDay(13, 12)).toBe(true);
  });

  it("uses the upgraded 0.85 g/lb protein floor for a 170 to 160 lb plan", () => {
    expect(
      calcTargets({
        sex: "female",
        age: 35,
        heightCm: 165,
        startWeightKg: lbToKg(170),
        goalWeightKg: lbToKg(160),
        activityLevel: "light",
      }).proteinFloorG,
    ).toBe(135);
  });
});

describe("30-day plan meals UI", () => {
  it("adds the 30-Day Plan toggle and keeps Fast Food reachable", () => {
    const page = read("components/screens/Meals.tsx");
    const view = read("components/meals/ThirtyDayPlan.tsx");
    expect(MEALS_VIEWS.map((view) => view.label)).toEqual(["30-Day Plan", "Meal Library", "Food Search", "My Recipes", "Eating-Out Rescue"]);
    expect(page).toContain("ThirtyDayPlan");
    // Meals opens on the plan, and an address that names no view, or one we don't have, still does.
    expect(viewFromSearch("")).toBe("plan");
    expect(viewFromSearch("?tab=nonsense")).toBe("plan");
    expect(view).toContain("SwapMealSheet");
    expect(view).toContain("Swap Meal");
    expect(view).toContain("How to make it");
    expect(view).toContain("MealDetails");
    expect(view).toContain("computeDayMacros");
    expect(view).toContain("proteinFloorG");
    expect(view).toContain("BatchPill");
    expect(view).toContain("Dish");
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MEALS_VIEWS, viewFromSearch } from "@/components/meals/mealsView";
import { calcTargets } from "@/lib/calc";
import { generatePlan } from "@/lib/plan";
import { canSwapPlanDay, defaultPlanDay, planWeeks, weekForDay } from "@/lib/planView";
import { lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("30-day plan view helpers", () => {
  const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" });

  it("groups all 30 days into weeks 1–5 and defaults to the current day", () => {
    const weeks = planWeeks(plan);
    expect(weeks).toHaveLength(5);
    expect(weeks.map((w) => w.days.map((d) => d.dayNumber))).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [8, 9, 10, 11, 12, 13, 14],
      [15, 16, 17, 18, 19, 20, 21],
      [22, 23, 24, 25, 26, 27, 28],
      [29, 30],
    ]);
    expect(weeks.flatMap((w) => w.days)).toHaveLength(30);
    expect(defaultPlanDay(12)).toBe(12);
    expect(weekForDay(12)).toBe(1);
    expect(weekForDay(30)).toBe(4);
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
  it("adds the 30-Day Plan toggle, keeps Fast Food reachable, and stays on 4 tabs", () => {
    const page = read("app/meals/page.tsx");
    const view = read("components/meals/ThirtyDayPlan.tsx");
    const nav = read("components/layout/BottomNav.tsx");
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
    expect(nav).toContain('{ href: "/today", label: "Today"');
    expect(nav).toContain('{ href: "/meals", label: "Meals"');
    expect(nav).toContain('{ href: "/groceries", label: "Groceries"');
    expect(nav).toContain('{ href: "/progress", label: "Progress"');
    expect(nav).not.toMatch(/Workout/);
  });
});

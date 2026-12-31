import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { buildPersonalizedPlan } from "@/lib/demoPlan";
import { buildGroceryList, isShopableGroceryName } from "@/lib/groceries";
import { keepLivedDays } from "@/lib/livedPlan";
import {
  formatRecipeIngredient,
  parseRecipeMetadataLine,
  parseRecipeText,
} from "@/lib/logic/customRecipes";
import { offlineTabHref, shouldUseDocumentNavigation } from "@/lib/offlineNav";
import { generatePlan, getMeal, setCustomMeals } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { raiseProtein } from "@/lib/protein";
import type { DailyPlan, GroceryItem } from "@/lib/types";
import { formatGroceryQty, inToCm, lbToKg } from "@/lib/units";
import { weightChartCopy } from "@/components/progress/WeightChart";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const TURKEY_CHILI = `Turkey Chili
1 lb ground turkey
1 can kidney beans
1 can diced tomatoes
1 onion
Brown turkey with onion. Add beans and tomatoes. Simmer 20 minutes.`;

const PROFILE = {
  id: "u1",
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
  startDate: "2027-01-01",
  createdAt: "2027-01-01T00:00:00.000Z",
  sex: "female" as const,
  age: 35,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  units: "imperial" as const,
};

function dayKcal(day: DailyPlan, target: number): number {
  const portions = dayPortions(day, target);
  return day.meals.reduce((sum, meal) => sum + getMeal(meal.mealId).calories * portions[meal.slot].portion, 0);
}

describe("P0-F1 turkey chili paste", () => {
  it("keeps real steps, drops the instruction ingredient, and estimates a pot serving count", () => {
    const draft = parseRecipeText(TURKEY_CHILI);
    expect(draft.ingredients.map((row) => row.name.toLowerCase())).toEqual([
      "ground turkey",
      "kidney beans",
      "diced tomatoes",
      "onion",
    ]);
    expect(draft.ingredients.some((row) => /brown turkey|simmer|add beans/i.test(row.name))).toBe(false);
    expect(draft.ingredients.find((row) => /onion/i.test(row.name))).toMatchObject({ qty: 1, name: "onion" });
    expect(formatRecipeIngredient(draft.ingredients.find((row) => /onion/i.test(row.name))!)).toBe("1 onion");
    expect(draft.steps.join(" ")).toMatch(/Brown turkey with onion/i);
    expect(draft.steps.join(" ")).toMatch(/Simmer 20 minutes/i);
    expect(draft.steps).not.toEqual(["Prepare the ingredients.", "Cook and serve."]);
    expect(draft.servings).toBeGreaterThanOrEqual(4);
    expect(draft.servingsEstimated).toBe(true);
    expect(draft.calories).toBeLessThan(600);
    expect(draft.calories).toBeGreaterThan(150);
    expect(draft.proteinG).toBeLessThan(80);
  });

  it("detects Serves 6", () => {
    expect(parseRecipeMetadataLine("Serves 6")).toEqual({ servings: 6 });
    const draft = parseRecipeText(`Turkey Chili
Serves 6
1 lb ground turkey
1 onion`);
    expect(draft.servings).toBe(6);
    expect(draft.servingsEstimated).toBeFalsy();
  });
});

describe("P0-F2 grocery instruction guard", () => {
  it("drops instruction lines from aggregation", () => {
    expect(isShopableGroceryName("Brown turkey with onion. Add beans and tomatoes. Simmer 20 m")).toBe(false);
    expect(isShopableGroceryName("1 onion")).toBe(true);
    setCustomMeals([{
      id: "cr-bad-chili-01",
      title: "Turkey Chili",
      slot: "dinner",
      servings: 4,
      prepMinutes: 20,
      calories: 320,
      proteinG: 28,
      carbs: 20,
      fat: 10,
      fiber: 6,
      ingredients: [
        { name: "ground turkey", qty: 0.25, unit: "lb", aisle: "meat_deli" },
        { name: "Brown turkey with onion. Add beans and tomatoes. Simmer 20 m", qty: 4, unit: "count", aisle: "meat_deli" },
      ],
      steps: ["Brown turkey with onion.", "Add beans and tomatoes.", "Simmer 20 minutes."],
      source: "paste",
      portionMultiplier: 1,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    }]);
    const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" }).map((day, index) =>
      index !== 0 ? day : { ...day, meals: day.meals.map((meal) => (meal.slot === "dinner" ? { ...meal, mealId: "cr-bad-chili-01", originalMealId: "cr-bad-chili-01" } : meal)) },
    );
    const list = buildGroceryList(plan, 0, {}, () => 1600);
    expect(list.some((item) => /simmer 20/i.test(item.name))).toBe(false);
    expect(list.some((item) => /ground turkey/i.test(item.name))).toBe(true);
    setCustomMeals([]);
  });
});

describe("P1-F4 swap keeps the day within target", () => {
  it("does not push the quesadilla swap over target by more than 75 kcal", () => {
    const built = buildPersonalizedPlan({
      ...PROFILE,
      age: 45,
      startWeightKg: lbToKg(179.2),
    });
    const target = built.targets.calorieTarget;
    expect(target).toBe(calcTargets({ ...PROFILE, age: 45, startWeightKg: lbToKg(179.2) }).calorieTarget);
    const day = built.plan[0];
    const swapped = {
      ...day,
      meals: day.meals.map((meal) => (meal.slot === "lunch" ? { ...meal, mealId: "m09" } : meal)),
    };
    const after = dayKcal(swapped, target);
    expect(Math.abs(after - target)).toBeLessThanOrEqual(75);
  });
});

describe("P1 Day 1 plan determinism", () => {
  it("returns the same Day 1 meals across repeated generation and reload paths", () => {
    const first = buildPersonalizedPlan(PROFILE);
    const second = buildPersonalizedPlan(PROFILE);
    const reversed = raiseProtein(
      generatePlan(PROFILE, [...MEALS].reverse()),
      PROFILE,
      calcTargets(PROFILE),
    );
    const ids = (plan: DailyPlan[]) => plan[0].meals.map((meal) => meal.mealId);
    expect(ids(second.plan)).toEqual(ids(first.plan));
    expect(ids(reversed)).toEqual(ids(raiseProtein(generatePlan(PROFILE), PROFILE, calcTargets(PROFILE))));
    const kept = keepLivedDays(first.plan, second.plan, PROFILE.startDate, { diet: "everything" });
    expect(ids(kept)).toEqual(ids(first.plan));
  });

  it("does not keep a previous meal that would duplicate another slot today", () => {
    const meal = (slot: DailyPlan["meals"][number]["slot"], mealId: string) => ({
      slot,
      mealId,
      originalMealId: mealId,
      swapCount: 0,
      eaten: false,
    });
    const previous: DailyPlan[] = [{
      dayNumber: 1,
      date: "2027-01-01",
      meals: [meal("lunch", "m11"), meal("dinner", "m19")],
    }];
    const rebuilt: DailyPlan[] = [{
      dayNumber: 1,
      date: "2027-01-01",
      meals: [meal("lunch", "m07"), meal("dinner", "m11")],
    }];
    const kept = keepLivedDays(previous, rebuilt, "2027-01-01", { diet: "everything" });
    expect(kept[0].meals.map((row) => row.mealId)).toEqual(["m07", "m11"]);
    expect(new Set(kept[0].meals.map((row) => row.mealId)).size).toBe(2);
  });
});

describe("P1-F8 single weigh-in chart", () => {
  it("shows the first point instead of the empty-state heading", () => {
    expect(weightChartCopy(0)).toMatchObject({
      title: "Your trend starts with a weigh-in",
      showPoint: false,
    });
    expect(weightChartCopy(1)).toEqual({
      title: "Your trend starts here",
      body: "Add tomorrow's weigh-in to see the line.",
      showPoint: true,
    });
    expect(read("components/progress/WeightChart.tsx")).toContain("Your trend starts here");
    expect(read("components/progress/WeightChart.tsx")).toContain("weighIns.length === 0");
  });
});

describe("P1-F9 grocery count nouns", () => {
  it.each([
    ["Pre-cooked chicken sausage links", 7, "7 links"],
    ["Eggs", 12, "12 eggs"],
    ["Banana", 2, "2 bananas"],
    ["Sweet potato", 4, "4 sweet potatoes"],
    ["Rice cakes", 3, "3 rice cakes"],
    ["Whole-grain crackers", 10, "10 crackers"],
    ["High-protein tortilla", 4, "4 tortillas"],
  ] as const)("%s %s → %s", (name, qty, expected) => {
    expect(formatGroceryQty(qty, "count", name)).toBe(expected);
  });

  it("never shows a bare number for yogurt", () => {
    const cups: GroceryItem = {
      key: "greek yogurt cup (5.3 oz)|count",
      food: { key: "greek yogurt cup", name: "Greek yogurt cup", aisle: "dairy_eggs", qty: 2, unit: "count" },
      name: "Greek yogurt (5.3 oz)",
      qty: 2,
      unit: "count",
      aisle: "dairy_eggs",
      checked: false,
      mealIds: [],
    };
    expect(formatGroceryQty(cups.qty, cups.unit, cups.name)).toBe("2 cups");
  });
});

describe("P1-F7 offline tab navigation", () => {
  it("uses a full document navigation when the browser is offline", () => {
    expect(shouldUseDocumentNavigation(false)).toBe(true);
    expect(shouldUseDocumentNavigation(true)).toBe(false);
    expect(offlineTabHref("/meals", false)).toEqual({ mode: "document", href: "/meals" });
    expect(offlineTabHref("/groceries", true)).toEqual({ mode: "client", href: "/groceries" });
    expect(read("components/layout/BottomNav.tsx")).toContain("navigator.onLine === false");
    expect(read("components/layout/BottomNav.tsx")).toContain("window.location.assign");
    expect(read("public/sw.js")).toMatch(/const CACHE = "autopilot30-v\d+"/);
  });
});

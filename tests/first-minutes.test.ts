import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isFreshStartDay, planPaceStatus } from "@/components/progress/pace";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { buildGroceryList, isPantryStaple, splitPantryStaples, tbspToCups } from "@/lib/groceries";
import { emptyState } from "@/lib/state";
import { formatQty, lbToKg } from "@/lib/units";
import type { GroceryItem } from "@/lib/types";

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
  dietPreference: "standard" as const,
  mealsPerDay: 3 as const,
};

describe("Day 1 progress copy", () => {
  it("says Fresh start and Day 1 instead of Catching up and 0% adherence", () => {
    const built = applyLocalQuiz(emptyState(), ANSWERS, "2027-01-01");
    expect(built).not.toBe("unhealthy");
    if (typeof built === "string") return;
    expect(isFreshStartDay(built.plan, built.logs, "2027-01-01")).toBe(true);
    expect(planPaceStatus(built.plan, built.logs, "2027-01-01")).toBe("Fresh start");
    expect(read("components/progress/PaceSummary.tsx")).toContain("Day 1");
    expect(read("components/progress/PaceSummary.tsx")).toContain("isFreshStartDay");
    expect(read("app/progress/page.tsx")).toContain('"Day 1"');
    expect(read("components/progress/pace.ts")).toContain("Fresh start");
  });
});

describe("Day 1 today strip", () => {
  it("shows the week of days 1–7 with upcoming days muted", () => {
    const header = read("components/today/StreakHeader.tsx");
    expect(header).toContain("weekRange");
    expect(header).toContain("disabled: n > currentDay");
    expect(read("components/ui/SlidingPills.tsx")).toContain("item.disabled");
  });
});

describe("grocery units and pantry staples", () => {
  it("converts 8+ tbsp to cups rounded to the nearest quarter cup", () => {
    const item: GroceryItem = {
      key: "salsa|tbsp", name: "Salsa", qty: 15.5, unit: "tbsp", aisle: "pantry_frozen", checked: false, mealIds: ["m03"],
    };
    expect(tbspToCups(item)).toMatchObject({ unit: "cup", qty: 1, key: "salsa|cup" });
    expect(tbspToCups({ ...item, qty: 7.5 }).unit).toBe("tbsp");
    expect(tbspToCups({ ...item, qty: 8 })).toMatchObject({ unit: "cup", qty: 0.5 });
  });

  it("does not print package yogurt as cups", () => {
    expect(formatQty(2, "count")).toBe("2");
    expect(read("lib/groceries.ts")).toContain('unit: "count"');
  });

  it("groups tiny spices and 1 tsp honey or oil as pantry staples", () => {
    expect(isPantryStaple({ key: "sea salt|tsp", name: "Sea salt", qty: 0.25, unit: "tsp", aisle: "pantry_frozen", checked: false, mealIds: [] })).toBe(true);
    expect(isPantryStaple({ key: "cinnamon|tsp", name: "Cinnamon", qty: 0.5, unit: "tsp", aisle: "pantry_frozen", checked: false, mealIds: [] })).toBe(true);
    expect(isPantryStaple({ key: "honey|tsp", name: "Honey", qty: 1, unit: "tsp", aisle: "pantry_frozen", checked: false, mealIds: [] })).toBe(true);
    expect(isPantryStaple({ key: "olive oil|tsp", name: "Olive oil", qty: 1, unit: "tsp", aisle: "pantry_frozen", checked: false, mealIds: [] })).toBe(true);
    expect(isPantryStaple({ key: "honey|tsp", name: "Honey", qty: 2, unit: "tsp", aisle: "pantry_frozen", checked: false, mealIds: [] })).toBe(false);

    const built = applyLocalQuiz(emptyState(), ANSWERS, "2027-01-01");
    if (typeof built === "string") return;
    const list = buildGroceryList(built.plan, 0, {}, () => built.targets!.calorieTarget);
    const { staples, mains } = splitPantryStaples(list);
    expect(staples.every(isPantryStaple)).toBe(true);
    expect(mains.some(isPantryStaple)).toBe(false);
    expect(read("app/groceries/page.tsx")).toContain("Pantry staples");
    expect(read("components/groceries/PantryStaples.tsx")).toContain("Pantry staples");
  });
});

describe("settings avatar and refunds brand", () => {
  it("uses a person icon in demo-like settings and names EasyLean on /refunds", () => {
    const settings = read("app/settings/page.tsx");
    expect(settings).toContain("localOnly ? <User");
    expect(settings).not.toContain("profile.sex?.[0]");
    const refunds = read("app/refunds/page.tsx");
    expect(refunds).toContain("EasyLean");
    expect(refunds).toContain("APP_NAME");
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isFreshStartDay, planPaceStatus, progressTiles } from "@/components/progress/pace";
import { paceDetail } from "@/components/progress/PaceSummary";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { buildGroceryList, isPantryStaple, splitPantryStaples } from "@/lib/groceries";
import { emptyState } from "@/lib/state";
import { foodAmount, storeAmount } from "@/lib/logic/storeFoods";
import { formatGroceryQty, formatQty, lbToKg } from "@/lib/units";
import { accountBadge } from "@/components/settings/settingsView";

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

describe("Day 1 progress copy", () => {
  it("says Fresh start and Day 1 instead of Catching up and 0% adherence", () => {
    const built = applyLocalQuiz(emptyState(), ANSWERS, "2027-01-01");
    expect(built).not.toBe("unhealthy");
    if (typeof built === "string") return;
    expect(isFreshStartDay(built.plan, built.logs, "2027-01-01")).toBe(true);
    expect(planPaceStatus(built.plan, built.logs, "2027-01-01")).toBe("Fresh start");
    expect(paceDetail(true, 0, 0)).toBe("Tick off your meals and steps");
    // Day 1 has no percentage and no zero anywhere: the adherence tile is gone and the rest wait for something to say.
    expect(progressTiles({ averagesKg: [], weighIns: 0, units: "imperial", startKg: ANSWERS.startWeightKg, goalKg: ANSWERS.goalWeightKg, followed: 0, fresh: true })).toEqual([]);
  });
});

// The Today day strip (hidden on day 1, days still to come switched off from day 2) is tested by rendering it,
// in tests/great-today.test.ts ("the day header").

describe("grocery units and pantry staples", () => {
  it("shows amounts the way a store sells them", () => {
    const sold = (name: string, qty: number, unit: string, aisle: "meat_deli" | "dairy_eggs") => {
      const amount = storeAmount(foodAmount({ name, qty, unit, aisle }));
      return formatGroceryQty(amount.qty, amount.unit, name);
    };
    expect(sold("93/7 lean ground beef", 6, "oz", "meat_deli")).toBe("1 lb");
    expect(sold("Large eggs", 5, "count", "dairy_eggs")).toMatch(/dozen/);
  });

  it("does not print package yogurt as cups", () => {
    expect(formatQty(2, "count")).toBe("2");
  });

  it("groups tiny spices and 1 tsp honey or oil as pantry staples", () => {
    expect(isPantryStaple({ name: "Sea salt" })).toBe(true);
    expect(isPantryStaple({ name: "Cinnamon" })).toBe(true);
    expect(isPantryStaple({ name: "Olive oil" })).toBe(true);
    expect(isPantryStaple({ name: "Red bell pepper" })).toBe(false);

    const built = applyLocalQuiz(emptyState(), ANSWERS, "2027-01-01");
    if (typeof built === "string") return;
    const list = buildGroceryList(built.plan, 0, {}, () => built.targets!.calorieTarget);
    const { staples, mains } = splitPantryStaples(list);
    expect(staples.every(isPantryStaple)).toBe(true);
    expect(mains.some(isPantryStaple)).toBe(false);
    expect(read("components/screens/Groceries.tsx")).toContain("Pantry staples");
    expect(read("components/groceries/PantryStaples.tsx")).toContain("Pantry staples");
  });
});

describe("settings avatar and refunds brand", () => {
  it("uses a person icon in demo-like settings and names EasyLean on /refunds", () => {
    // Demo, filming and the quiz preview have no account to name; neither does a session that is still loading.
    expect(accountBadge(null, true, false)).toBe("person");
    expect(accountBadge("sam@example.com", true, false)).toBe("person");
    expect(accountBadge(null, false, true)).toBe("person");
    expect(accountBadge("sam@example.com", false, false)).toBe("S");
    expect(read("app/settings/page.tsx")).not.toContain("profile.sex?.[0]");
    const refunds = read("app/refunds/page.tsx");
    expect(refunds).toContain("EasyLean");
    expect(refunds).toContain("APP_NAME");
  });
});

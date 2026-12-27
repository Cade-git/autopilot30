import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { mealMeatFamilies, mealProteinFamilies, pickWeekCoreProteins } from "@/lib/coreProteins";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/meals";
import { isDemo } from "@/lib/demo";
import { createQuickDemoState } from "@/lib/demoSeed";
import { DEMO_STORAGE_KEY } from "@/lib/demoSession";
import { rankEatingOutOrders, remainingDayBudget, topEatingOutPicks } from "@/lib/eatingOut";
import { buildGroceryList } from "@/lib/groceries";
import { hasCompletedQuiz, isPlaceholderProfile } from "@/lib/onboardingGate";
import { generatePlan, getMeal } from "@/lib/plan";
import { raiseProtein } from "@/lib/protein";
import { REF_COOKIE } from "@/lib/referral";
import { ensureShareRef, planShareContainsPrivateWeight, planShareText } from "@/lib/sharePlan";
import { emptyState } from "@/lib/state";
import { sundayPrepTips } from "@/lib/sundayPrep";
import { STORAGE_KEY } from "@/lib/config";
import { inToCm, lbToKg } from "@/lib/units";
import { proxy } from "@/proxy";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const PROFILE = { dietPreference: "standard" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("weekly 3–4 core protein clustering", () => {
  it("clusters Week 1 around 3–4 proteins and cuts distinct meats versus an unclustered shop", () => {
    const cores = pickWeekCoreProteins(MEALS, "standard", 0);
    expect(cores.length).toBeGreaterThanOrEqual(3);
    expect(cores.length).toBeLessThanOrEqual(4);

    const plan = generatePlan(PROFILE);
    const weekMeals = plan.slice(0, 7).flatMap((day) => day.meals.map((meal) => getMeal(meal.mealId)));
    const meatFamilies = new Set(weekMeals.flatMap((meal) => mealMeatFamilies(meal)));
    expect(meatFamilies.size).toBeLessThanOrEqual(4);

    const list = buildGroceryList(plan, 0, {}, () => 1630);
    const meats = list.filter((item) => item.aisle === "meat_deli");
    expect(meats.length).toBeLessThanOrEqual(6);
    expect(list.length).toBeLessThan(54);

    const targets = calcTargets({
      sex: "female",
      age: 35,
      heightCm: inToCm(65),
      startWeightKg: lbToKg(180),
      goalWeightKg: lbToKg(155),
      activityLevel: "light",
    });
    const raised = raiseProtein(plan, { ...PROFILE, sex: "female" }, targets);
    const raisedMeats = buildGroceryList(raised, 0, {}, () => targets.calorieTarget).filter((item) => item.aisle === "meat_deli");
    expect(raisedMeats.length).toBeLessThanOrEqual(6);
  });

  it("still respects diet, likes, dislikes, and breakfast/lunch/dinner variety", () => {
    const vegetarian = generatePlan({ ...PROFILE, dietPreference: "vegetarian" });
    for (const day of vegetarian.slice(0, 7)) {
      for (const planned of day.meals) {
        expect(getMeal(planned.mealId).tags).toContain("vegetarian");
      }
    }

    const noSeafood = generatePlan(PROFILE, MEALS, [], { foodDislikes: ["fish_seafood"] });
    const weekFamilies = new Set(
      noSeafood.slice(0, 7).flatMap((day) => day.meals.flatMap((meal) => mealProteinFamilies(getMeal(meal.mealId)))),
    );
    expect([...weekFamilies].some((family) => ["salmon", "tuna", "cod", "shrimp"].includes(family))).toBe(false);

    const liked = pickWeekCoreProteins(MEALS, "standard", 0, ["chicken"]);
    expect(liked).toContain("chicken");

    const slots = new Set(generatePlan(PROFILE).slice(0, 7).flatMap((day) => day.meals.map((meal) => meal.slot)));
    expect(slots.has("breakfast") && slots.has("lunch") && slots.has("dinner")).toBe(true);
  });

  it("builds compact Sunday prep tips from the week's proteins", () => {
    const tips = sundayPrepTips(generatePlan(PROFILE), 0, "standard");
    expect(tips.length).toBeGreaterThanOrEqual(3);
    expect(tips.length).toBeLessThanOrEqual(4);
    expect(tips.every((tip) => tip.length < 140)).toBe(true);
    expect(read("app/groceries/page.tsx")).toContain("Copy / Share list");
    expect(read("app/groceries/page.tsx")).toContain("Hide checked");
    expect(read("components/groceries/SundayPrepTips.tsx")).toContain("Sunday Prep Tips");
  });
});

describe("Eating-Out Rescue filters", () => {
  it("filters by remaining calories, diet, and foodDislikes", () => {
    const budget = remainingDayBudget(1630, 130, 1200, 80);
    expect(budget.remainingCalories).toBe(430);
    const ranked = rankEatingOutOrders("standard", [], budget);
    expect(ranked.some((row) => row.fitsBudget)).toBe(true);
    expect(ranked.filter((row) => row.fitsBudget).every((row) => row.order.calories <= 430)).toBe(true);
    expect(ranked[0].fitsBudget).toBe(true);

    const vegetarian = rankEatingOutOrders("vegetarian", [], remainingDayBudget(1800, 120, 0, 0));
    expect(vegetarian.length).toBeGreaterThan(0);
    expect(vegetarian.every((row) => row.order.vegetarian)).toBe(true);

    const noPork = rankEatingOutOrders("no_pork", [], remainingDayBudget(1800, 120, 0, 0));
    expect(noPork.every((row) => !row.order.containsPork)).toBe(true);

    const noChicken = rankEatingOutOrders("standard", ["chicken"], remainingDayBudget(1800, 120, 0, 0));
    expect(noChicken.every((row) => !/chicken/i.test(`${row.order.order} ${row.order.tip ?? ""}`))).toBe(true);

    const picks = topEatingOutPicks("standard", [], remainingDayBudget(1630, 130, 1400, 100));
    expect(picks.every((order) => order.calories <= 230)).toBe(true);
    expect(FAST_FOOD.some((order) => order.tip?.toLowerCase().includes("no mayo") || order.order.toLowerCase().includes("no mayo"))).toBe(true);
  });

  it("keeps Eating-Out Rescue optional on Meals and Today", () => {
    expect(read("app/meals/page.tsx")).toContain("Eating-Out Rescue");
    expect(read("components/meals/EatingOutRescue.tsx")).toContain("Log to Today");
    expect(read("components/meals/EatingOutRescue.tsx")).toContain("Swap into Today");
    expect(read("app/today/page.tsx")).toContain("Eating out?");
    expect(read("components/layout/BottomNav.tsx")).toContain('{ href: "/today", label: "Today"');
    expect(read("components/layout/BottomNav.tsx")).not.toMatch(/Eating/);
  });
});

describe("share text and referral capture", () => {
  it("builds a brag line that never leaks private weight", () => {
    const text = planShareText({ calorieTarget: 1850, proteinFloorG: 145, refCode: "cade2027" });
    expect(text).toBe(
      "Just got my 30-day EasyLean plan — 1,850 cal · 145g protein · zero calorie tracking. Try it free: https://easylean.app?ref=cade2027",
    );
    expect(planShareContainsPrivateWeight(text, [180, 155, 81.6])).toBe(false);
    expect(text).not.toMatch(/180|155|lb|kg|weight/i);
    expect(read("app/today/page.tsx")).toContain("SharePlanButton");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("SharePlanButton");
    expect(read("components/share/SharePlanButton.tsx")).toContain("Share My 2027 Plan");
  });

  it("captures ?ref= into the one referral cookie and ignores junk codes", async () => {
    const visit = async (path: string) => (await proxy(new NextRequest(`https://site.test${path}`))).cookies.get(REF_COOKIE)?.value;
    expect(await visit("/?ref=friend_01")).toBe("friend_01");
    expect(await visit("/demo?utm=1&ref=launch-week")).toBe("launch-week");
    expect(await visit("/?ref=bad%20code")).toBeUndefined();
    expect(await visit("/?ref=%3Cscript%3E")).toBeUndefined();
    expect(await visit("/api/foods/search?ref=friend_01")).toBeUndefined();
    // Every code made for "Share My 2027 Plan" is one the cookie accepts.
    const made = ensureShareRef(memoryStorage());
    expect(await visit(`/?ref=${made}`)).toBe(made);
    expect(read("app/api/auth/signup/route.ts")).toContain("REF_COOKIE");
  });
});

describe("/demo quick-entry and isolation", () => {
  it("opens a pre-populated demo app without touching a real account plan", () => {
    const demo = createQuickDemoState("2027-01-12");
    expect(demo.access).toBe("paid");
    expect(demo.profile?.id.startsWith("demo-user-")).toBe(true);
    expect(isDemo(demo)).toBe(false);
    expect(isPlaceholderProfile(demo)).toBe(true);
    expect(hasCompletedQuiz(demo)).toBe(false);
    expect(demo.plan).toHaveLength(30);
    expect(DEMO_STORAGE_KEY).toBe("autopilot30:demo-state");
    expect(STORAGE_KEY).toBe("autopilot30:v1");
    expect(DEMO_STORAGE_KEY).not.toBe(STORAGE_KEY);

    const jump = read("lib/store.tsx");
    expect(jump).toContain("jumpToDemoApp");
    expect(jump).toContain("createQuickDemoState");
    expect(jump).toContain("saveDemoState(next)");
    expect(read("app/demo/page.tsx")).toContain("DemoQuickEntry");
    expect(read("components/demo/DemoQuickEntry.tsx")).toContain("Jump straight to Demo App →");
    expect(read("components/demo/DemoPaywall.tsx")).toContain("Skip paywall → Enter Demo App");
    expect(read("components/demo/DemoQuiz.tsx")).toContain("resetDemoSession");
    expect(emptyState().plan).toEqual([]);
  });
});

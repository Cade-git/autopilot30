import { describe, expect, it } from "vitest";
import { calcTargets, rollingAverage } from "@/lib/calc";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/meals";
import { addDays, daysBetween } from "@/lib/dates";
import { createDemoState } from "@/lib/demoSeed";
import { buildGroceryList, WEEK_COUNT } from "@/lib/groceries";
import { currentDayNumber, fastFoodAllowed, findSwap, fitsSlot, generatePlan, getMeal, passesDietFilter } from "@/lib/plan";
import { dayPortions, scaleIngredient } from "@/lib/portions";
import { adherence, missedDays, streak } from "@/lib/progress";
import type { DailyLog, DailyPlan, DietPreference } from "@/lib/types";
import { formatQty, inToCm, lbToKg } from "@/lib/units";

const TODAY = "2027-01-07";
const DIETS: DietPreference[] = ["standard", "no_pork", "vegetarian", "microwave_only"];

describe("targets", () => {
  it("matches the blueprint's worked example", () => {
    expect(
      calcTargets({ sex: "female", age: 35, heightCm: inToCm(65), startWeightKg: lbToKg(180), goalWeightKg: lbToKg(155), activityLevel: "light" }),
    ).toEqual({ bmr: 1512, tdee: 2079, calorieTarget: 1630, proteinFloorG: 115, stepTarget: 8000, floorApplied: false });
  });
  it("applies the 1,350 and 1,600 kcal floors", () => {
    expect(
      calcTargets({ sex: "female", age: 50, heightCm: inToCm(62), startWeightKg: lbToKg(150), goalWeightKg: lbToKg(135), activityLevel: "sedentary" }),
    ).toMatchObject({ bmr: 1254, tdee: 1504, calorieTarget: 1350, floorApplied: true });
    expect(
      calcTargets({ sex: "male", age: 70, heightCm: 165, startWeightKg: 60, goalWeightKg: 58, activityLevel: "sedentary" }),
    ).toMatchObject({ calorieTarget: 1600, floorApplied: true });
  });
  it("clamps protein to 80–180 g and uses the lower of goal and start", () => {
    const base = { sex: "male", age: 30, heightCm: 180, activityLevel: "very" } as const;
    expect(calcTargets({ ...base, startWeightKg: 200, goalWeightKg: 180 }).proteinFloorG).toBe(180);
    expect(calcTargets({ ...base, startWeightKg: 45, goalWeightKg: 90 }).proteinFloorG).toBe(80);
  });
});

describe("dates", () => {
  it("handles month ends and daylight saving", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2027-03-01", "2027-03-31")).toBe(30);
    expect(daysBetween("2027-10-15", "2027-11-15")).toBe(31);
  });
  it("clamps the day number to 1–30", () => {
    expect(currentDayNumber("2027-01-01", TODAY)).toBe(7);
    expect(currentDayNumber("2027-01-01", "2027-03-01")).toBe(30);
  });
});

describe("seed data", () => {
  it("has 28 meals and 10 orders under 600 kcal", () => {
    expect(MEALS.map((m) => m.id)).toEqual(Array.from({ length: 28 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`));
    expect(FAST_FOOD).toHaveLength(10);
    expect(FAST_FOOD.every((f) => f.calories < 600)).toBe(true);
    expect(MEALS.every((m) => m.steps.length >= 3 && m.steps.length <= 4)).toBe(true);
  });
  it("puts each ingredient in one aisle", () => {
    const aisles = new Map<string, string>();
    for (const i of MEALS.flatMap((m) => m.ingredients)) {
      expect(aisles.get(i.name) ?? i.aisle).toBe(i.aisle);
      aisles.set(i.name, i.aisle);
    }
  });
  it("hides pork orders from no-pork users", () => {
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "no_pork")).map((f) => f.id)).not.toContain("f03");
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "vegetarian")).map((f) => f.id)).toEqual(["f06"]);
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "microwave_only"))).toHaveLength(10);
  });
});

describe.each(DIETS)("30-day plan: %s", (dietPreference) => {
  it.each([2, 3] as const)("%i meals: allowed, no same-day or back-to-back repeats, valid swaps", (mealsPerDay) => {
    const plan = generatePlan({ dietPreference, mealsPerDay, startDate: "2027-01-01" });
    expect(plan).toHaveLength(30);
    plan.forEach((day, i) => {
      const ids = day.meals.map((m) => m.mealId);
      expect(new Set(ids).size).toBe(ids.length);
      day.meals.forEach((pm, s) => {
        const meal = getMeal(pm.mealId);
        expect(passesDietFilter(meal, dietPreference) && fitsSlot(meal, pm.slot)).toBe(true);
        if (i > 0) expect(plan[i - 1].meals[s].mealId).not.toBe(pm.mealId);
        const swap = findSwap(day, pm.slot, { dietPreference });
        if (swap) {
          expect(Math.abs(swap.calories - meal.calories)).toBeLessThanOrEqual(75);
          expect(passesDietFilter(swap, dietPreference) && fitsSlot(swap, pm.slot)).toBe(true);
          expect(ids).not.toContain(swap.id);
        }
      });
    });
  });
});

describe("swap order", () => {
  it("prefers meals not used recently, then highest protein, and cycles", () => {
    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    day.meals[2].mealId = "m13"; // 480 kcal dinner
    const [top] = MEALS.filter((m) => m.id !== "m13" && fitsSlot(m, "dinner") && Math.abs(m.calories - 480) <= 75).sort((a, b) => b.proteinG - a.proteinG);
    const profile = { dietPreference: "standard" as const };
    const first = findSwap(day, "dinner", profile)!;
    expect(first.id).toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { recentMealIds: new Set([top.id]) })!.id).not.toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { offeredMealIds: new Set([top.id]) })!.id).not.toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { offeredMealIds: new Set(MEALS.map((m) => m.id)) })!.id).toBe(top.id);
  });
});

describe("rolling average", () => {
  it("skips missing days and only looks back 7", () => {
    const logs: Record<string, DailyLog> = {
      "2027-01-01": { date: "2027-01-01", stepsDone: false, weightKg: 80 },
      "2027-01-04": { date: "2027-01-04", stepsDone: false, weightKg: 82 },
    };
    expect(rollingAverage(logs, "2027-01-03")).toBe(80);
    expect(rollingAverage(logs, "2027-01-07")).toBe(81);
    expect(rollingAverage(logs, "2027-01-08")).toBe(82);
    expect(rollingAverage(logs, "2027-01-20")).toBeNull();
  });
});

describe("demo user", () => {
  const demo = createDemoState(TODAY);
  it("is on day 7 with a 3-day streak and 71% adherence", () => {
    expect(currentDayNumber(demo.profile!.startDate, TODAY)).toBe(7);
    expect(demo.logs[TODAY]).toBeUndefined();
    expect(streak(demo.plan, demo.logs, TODAY)).toBe(3);
    expect(adherence(demo.plan, demo.logs, TODAY)).toBe(71); // 15 of 21
  });
  it("forgiven days bridge the streak without adding to it", () => {
    const missed = missedDays(demo.plan, demo.logs, TODAY);
    expect(missed.map((d) => d.dayNumber)).toEqual([1, 3]);
    const logs = { ...demo.logs };
    for (const d of missed) logs[d.date] = { ...logs[d.date], forgiven: true };
    expect(streak(demo.plan, logs, TODAY)).toBe(4);
    expect(adherence(demo.plan, logs, TODAY)).toBe(80); // 12 of 15
    expect(logs[missed[0].date].weightKg).toBeDefined();
  });
});

describe("groceries", () => {
  const TARGET = () => 1630;
  const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
  it("sums a week, skips fast food, and scopes checks to the week", () => {
    const week = plan.findIndex((d) => d.meals.some((m) => m.mealId === "m07")) / 7 | 0;
    const checks = { [`${week}:rotisserie chicken|oz`]: true };
    const list = buildGroceryList(plan, week, checks, TARGET);
    const servings = plan
      .slice(week * 7, week * 7 + 7)
      .flatMap((d) => d.meals.filter((m) => m.mealId === "m07").map((m) => dayPortions(d, TARGET())[m.slot].portion))
      .reduce((sum, portion) => sum + portion, 0);
    const chicken = list.find((i) => i.key === "rotisserie chicken|oz")!;
    expect(chicken).toMatchObject({ qty: Math.round(servings * 5), checked: true, mealIds: ["m07"] });

    const eatingOut = plan.map((d) => ({ ...d, meals: d.meals.map((m) => (m.mealId === "m07" ? { ...m, fastFoodOrderId: "f01" } : m)) }));
    expect(buildGroceryList(eatingOut, week, {}, TARGET).some((i) => i.key === chicken.key)).toBe(false);
    expect(buildGroceryList(plan, week + 1, checks, TARGET).some((i) => i.checked)).toBe(false);
  });
  it("covers only days 29–30 in week 5", () => {
    const ids = new Set(plan.slice(28).flatMap((d) => d.meals.map((m) => m.mealId)));
    expect(buildGroceryList(plan, 4, {}, TARGET).flatMap((i) => i.mealIds).every((id) => ids.has(id))).toBe(true);
  });
  it("consolidates Week 2 cup and tbsp splits and tidies 5.3 oz yogurt cups", () => {
    const list = buildGroceryList(plan, 1, {}, TARGET);
    const yogurt = list.filter((i) => i.name === "Plain nonfat Greek yogurt");
    const cheese = list.filter((i) => i.name === "Shredded cheese");
    const salsa = list.filter((i) => i.name === "Salsa");
    expect(yogurt).toHaveLength(1);
    expect(cheese).toHaveLength(1);
    expect(salsa).toHaveLength(1);
    expect(yogurt[0]).toMatchObject({ unit: "cup", key: "plain nonfat greek yogurt|cup" });
    expect(cheese[0]).toMatchObject({ unit: "cup", key: "shredded cheese|cup" });
    expect(salsa[0]).toMatchObject({ unit: "cup", key: "salsa|cup" });
    expect(formatQty(yogurt[0].qty, yogurt[0].unit)).toMatch(/cups?$/);
    expect(formatQty(cheese[0].qty, cheese[0].unit)).toMatch(/cups?$/);
    expect(formatQty(salsa[0].qty, salsa[0].unit)).toMatch(/cups?$/);

    const cups = list.find((i) => i.key === "greek yogurt cup (5.3 oz)|count")!;
    expect(cups).toMatchObject({ name: "Greek yogurt (5.3 oz)", unit: "cup" });
    expect(Number.isInteger(cups.qty)).toBe(true);
    expect(`${cups.name} ${formatQty(cups.qty, cups.unit)}`).toMatch(/^Greek yogurt \(5\.3 oz\) \d+ cups?$/);
    expect(list.some((i) => i.name === "Greek yogurt cup (5.3 oz)")).toBe(false);
  });
  it("never lists the same ingredient as both cups and tablespoons", () => {
    for (let week = 0; week < WEEK_COUNT; week++) {
      const list = buildGroceryList(plan, week, {}, TARGET);
      const units = new Map<string, Set<string>>();
      for (const item of list) {
        const set = units.get(item.name) ?? new Set<string>();
        set.add(item.unit);
        units.set(item.name, set);
      }
      for (const [name, set] of units) {
        expect(set.has("cup") && set.has("tbsp"), `${name} week ${week + 1}`).toBe(false);
      }
    }
  });
  it("keeps a consolidated item checked when either split unit was ticked", () => {
    const week = 1;
    const tbspChecked = buildGroceryList(plan, week, { [`${week}:salsa|tbsp`]: true }, TARGET);
    expect(tbspChecked.find((i) => i.key === "salsa|cup")?.checked).toBe(true);
  });
});

describe("portions", () => {
  const kcal = (day: DailyPlan, target: number) => {
    const p = dayPortions(day, target);
    return day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * p[m.slot].portion, 0);
  };
  const targets = Array.from({ length: 30 }, (_, i) => 1350 + i * 90); // 1,350–3,960

  it.each(DIETS)("%s: every day reaches the target without overshooting much", (dietPreference) => {
    for (const mealsPerDay of [2, 3] as const)
      for (const target of targets)
        for (const day of generatePlan({ dietPreference, mealsPerDay, startDate: "2027-01-01" })) {
          expect(kcal(day, target)).toBeGreaterThanOrEqual(target);
          expect(kcal(day, target)).toBeLessThanOrEqual(target + 140);
        }
  });

  it.each(DIETS)("%s: a swap stays at or above target and leaves other meals alone", (dietPreference) => {
    for (const target of [1350, 1630, 2400])
      for (const day of generatePlan({ dietPreference, mealsPerDay: 3, startDate: "2027-01-01" }))
        for (const { slot } of day.meals) {
          const next = findSwap(day, slot, { dietPreference });
          if (!next) continue;
          const swapped = { ...day, meals: day.meals.map((m) => (m.slot === slot ? { ...m, mealId: next.id } : m)) };
          expect(kcal(swapped, target)).toBeGreaterThanOrEqual(target);
          const [a, b] = [dayPortions(day, target), dayPortions(swapped, target)];
          for (const m of day.meals) if (m.slot !== slot) expect(b[m.slot]).toEqual(a[m.slot]);
        }
  });

  it("reports how far a fast-food order falls short", () => {
    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 2, startDate: "2027-01-01" });
    const out = { ...day, meals: day.meals.map((m) => (m.slot === "lunch" ? { ...m, fastFoodOrderId: "f10" } : m)) };
    const lunch = getMeal(day.meals[0].mealId).calories * dayPortions(day, 2400).lunch.portion;
    expect(dayPortions(out, 2400).lunch.shortfallKcal).toBe(Math.round(lunch - 310));
  });

  it("rounds ingredients to measurable amounts", () => {
    const ing = (qty: number, unit: string) => ({ name: "x", qty, unit, aisle: "produce" as const });
    expect(scaleIngredient(ing(1 / 3, "cup"), 1)).toBe(1 / 3);
    expect(scaleIngredient(ing(1 / 3, "cup"), 1.5)).toBe(0.5);
    expect(scaleIngredient(ing(5, "oz"), 1.25)).toBe(6.5);
    expect(scaleIngredient(ing(10, "count"), 1.25)).toBe(13);
  });
});

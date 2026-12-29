import { describe, expect, it } from "vitest";
import { calcTargets, rollingAverage } from "@/lib/calc";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/meals";
import { addDays, daysBetween } from "@/lib/dates";
import { createDemoState } from "@/lib/demoSeed";
import { buildGroceryList, WEEK_COUNT } from "@/lib/groceries";
import { computeDayMacros, computeEatenMacros } from "@/lib/logic";
import { normalizeFavoriteMealIds, toggleFavoriteMealIds } from "@/lib/logic/favorites";
import { currentDayNumber, fastFoodAllowed, findSwap, fitsSlot, generatePlan, getMeal, passesDietFilter } from "@/lib/plan";
import { dayPortions, scaleIngredient } from "@/lib/portions";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import { adherence, missedDays, streak } from "@/lib/progress";
import type { DailyLog, DailyPlan, DietPreference } from "@/lib/types";
import { formatQty, inToCm, lbToKg } from "@/lib/units";

const TODAY = "2027-01-07";
const DIETS: DietPreference[] = ["standard", "no_pork", "vegetarian", "microwave_only"];

describe("targets", () => {
  it("matches the blueprint's worked example", () => {
    expect(
      calcTargets({ sex: "female", age: 35, heightCm: inToCm(65), startWeightKg: lbToKg(180), goalWeightKg: lbToKg(155), activityLevel: "light" }),
    ).toEqual({ bmr: 1512, tdee: 2079, calorieTarget: 1630, proteinFloorG: 130, stepTarget: 8000, floorApplied: false });
  });
  it("applies the 1,350 and 1,600 kcal floors", () => {
    expect(
      calcTargets({ sex: "female", age: 50, heightCm: inToCm(62), startWeightKg: lbToKg(150), goalWeightKg: lbToKg(135), activityLevel: "sedentary" }),
    ).toMatchObject({ bmr: 1254, tdee: 1504, calorieTarget: 1350, floorApplied: true });
    expect(
      calcTargets({ sex: "male", age: 70, heightCm: 165, startWeightKg: 60, goalWeightKg: 58, activityLevel: "sedentary" }),
    ).toMatchObject({ calorieTarget: 1600, floorApplied: true });
  });
  it("uses 0.85 g per lb of the lower of goal and start, rounded to 5 g", () => {
    expect(
      calcTargets({ sex: "female", age: 35, heightCm: inToCm(65), startWeightKg: lbToKg(170), goalWeightKg: lbToKg(160), activityLevel: "light" }).proteinFloorG,
    ).toBe(135);
  });
  it("rounds a 150 lb reference weight to a 130 g protein floor", () => {
    expect(
      calcTargets({ sex: "female", age: 35, heightCm: inToCm(65), startWeightKg: lbToKg(150), goalWeightKg: lbToKg(150), activityLevel: "light" }).proteinFloorG,
    ).toBe(130);
  });
  it("clamps protein to 90–210 g and uses the lower of goal and start", () => {
    const base = { sex: "male", age: 30, heightCm: 180, activityLevel: "very" } as const;
    expect(calcTargets({ ...base, startWeightKg: 200, goalWeightKg: 180 }).proteinFloorG).toBe(210);
    expect(calcTargets({ ...base, startWeightKg: 45, goalWeightKg: 90 }).proteinFloorG).toBe(90);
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
  it("has 68 meals and chain orders under 600 kcal", () => {
    expect(MEALS.map((m) => m.id)).toEqual(Array.from({ length: 68 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`));
    expect(FAST_FOOD.length).toBeGreaterThanOrEqual(10);
    expect(FAST_FOOD.every((f) => f.calories < 600)).toBe(true);
    for (const chain of ["Chipotle", "Chick-fil-A", "Starbucks", "Panera", "Subway", "Panda Express", "McDonald's", "Wendy's"]) {
      expect(FAST_FOOD.some((f) => f.chain === chain)).toBe(true);
    }
    expect(MEALS.every((m) => m.steps.length >= 3 && m.steps.length <= 4)).toBe(true);
  });
  it("gives every meal integer calories, protein, carbs, fat, and fiber", () => {
    for (const meal of MEALS) {
      for (const key of ["calories", "proteinG", "carbs", "fat", "fiber"] as const) {
        expect(Number.isInteger(meal[key]), `${meal.id} ${key}`).toBe(true);
        expect(meal[key], `${meal.id} ${key}`).toBeGreaterThanOrEqual(0);
      }
    }
    expect(getMeal("m10")).toMatchObject({ calories: 667, proteinG: 28, carbs: 70, fat: 32, fiber: 20 });
    expect(getMeal("m11")).toMatchObject({ calories: 556, proteinG: 41, carbs: 48, fat: 22, fiber: 9 });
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
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "vegetarian")).every((f) => f.vegetarian)).toBe(true);
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "vegetarian")).length).toBeGreaterThan(1);
    expect(FAST_FOOD.filter((f) => fastFoodAllowed(f, "microwave_only"))).toHaveLength(FAST_FOOD.length);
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
    const dinner = getMeal("m13");
    day.meals[2].mealId = dinner.id;
    const [top] = MEALS.filter((m) => m.id !== dinner.id && fitsSlot(m, "dinner") && Math.abs(m.calories - dinner.calories) <= 75).sort((a, b) => b.proteinG - a.proteinG);
    const profile = { dietPreference: "standard" as const };
    const first = findSwap(day, "dinner", profile)!;
    expect(first.id).toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { recentMealIds: new Set([top.id]) })!.id).not.toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { offeredMealIds: new Set([top.id]) })!.id).not.toBe(top.id);
    expect(findSwap(day, "dinner", profile, MEALS, { offeredMealIds: new Set(MEALS.map((m) => m.id)) })!.id).toBe(top.id);
  });
  it("ranks a compatible favorite first", () => {
    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    const dinner = getMeal(day.meals.find((m) => m.slot === "dinner")!.mealId);
    const favorite = MEALS.find((m) => m.id !== dinner.id && fitsSlot(m, "dinner") && Math.abs(m.calories - dinner.calories) <= 75 && !day.meals.some((p) => p.mealId === m.id));
    expect(favorite).toBeDefined();
    const swap = findSwap(day, "dinner", { dietPreference: "standard" }, MEALS, { favoriteMealIds: [favorite!.id] });
    expect(swap?.id).toBe(favorite!.id);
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

describe("macros", () => {
  it("scales planned and eaten totals by the day's portions", () => {
    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    const target = 1630;
    const portions = dayPortions(day, target);
    const planned = computeDayMacros(day, target);
    const expected = day.meals.reduce(
      (sum, meal) => {
        const food = getMeal(meal.mealId);
        const portion = portions[meal.slot].portion;
        return {
          calories: sum.calories + food.calories * portion,
          proteinG: sum.proteinG + food.proteinG * portion,
          carbs: sum.carbs + food.carbs * portion,
          fat: sum.fat + food.fat * portion,
          fiber: sum.fiber + food.fiber * portion,
        };
      },
      { calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0 },
    );
    expect(planned).toEqual(expected);
    expect(computeEatenMacros(day, target)).toEqual({ calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0 });

    const eatenDay = { ...day, meals: day.meals.map((m, i) => ({ ...m, eaten: i === 0 })) };
    const first = getMeal(eatenDay.meals[0].mealId);
    const portion = portions[eatenDay.meals[0].slot].portion;
    expect(computeEatenMacros(eatenDay, target)).toEqual({
      calories: first.calories * portion,
      proteinG: first.proteinG * portion,
      carbs: first.carbs * portion,
      fat: first.fat * portion,
      fiber: first.fiber * portion,
    });
    expect(computeEatenMacros(eatenDay, target).calories).toBeLessThan(planned.calories);
  });
});

describe("favorites", () => {
  it("defaults, toggles, and ignores unknown IDs", () => {
    expect(emptyState().favoriteMealIds).toEqual([]);
    expect(toggleFavoriteMealIds([], "m01")).toEqual(["m01"]);
    expect(toggleFavoriteMealIds(["m01"], "m01")).toEqual([]);
    expect(toggleFavoriteMealIds(["m01"], "nope")).toEqual(["m01"]);
    expect(normalizeFavoriteMealIds(["m01", "m01", "nope", 3])).toEqual(["m01"]);
    const saved = { ...emptyState(), favoriteMealIds: undefined };
    expect(isAppState(saved)).toBe(true);
    expect(isAppState({ ...emptyState(), favoriteMealIds: ["m07", "m21"] })).toBe(true);
    expect(isAppState({ ...emptyState(), favoriteMealIds: ["nope"] })).toBe(false);
  });
  it("recommends favorites more often without back-to-back repeats", () => {
    const profile = { dietPreference: "standard" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };
    const plain = generatePlan(profile);
    const boosted = generatePlan(profile, MEALS, ["m01", "m07", "m21"]);
    const count = (plan: typeof plain, id: string) => plan.flatMap((d) => d.meals).filter((m) => m.mealId === id).length;
    expect(count(boosted, "m01") + count(boosted, "m07") + count(boosted, "m21")).toBeGreaterThan(
      count(plain, "m01") + count(plain, "m07") + count(plain, "m21"),
    );
    boosted.forEach((day, i) => {
      const ids = day.meals.map((m) => m.mealId);
      expect(new Set(ids).size).toBe(ids.length);
      if (i > 0) day.meals.forEach((pm, s) => expect(boosted[i - 1].meals[s].mealId).not.toBe(pm.mealId));
    });
    const unique = new Set(boosted.flatMap((d) => d.meals.map((m) => m.mealId)));
    expect(unique.size).toBeGreaterThan(8);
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
    const rotisserieMeal = plan.flatMap((d) => d.meals).find((m) => getMeal(m.mealId).ingredients.some((i) => i.name === "Rotisserie chicken"));
    expect(rotisserieMeal).toBeDefined();
    const week = plan.findIndex((d) => d.meals.some((m) => getMeal(m.mealId).ingredients.some((i) => i.name === "Rotisserie chicken"))) / 7 | 0;
    const checks = { [`${week}:rotisserie chicken|oz`]: true };
    const list = buildGroceryList(plan, week, checks, TARGET);
    const chicken = list.find((i) => i.key === "rotisserie chicken|oz")!;
    expect(chicken.checked).toBe(true);
    expect(chicken.qty).toBeGreaterThan(0);
    expect(chicken.mealIds.length).toBeGreaterThan(0);

    const eatingOut = plan.map((d) => ({
      ...d,
      meals: d.meals.map((m) => (getMeal(m.mealId).ingredients.some((i) => i.name === "Rotisserie chicken") ? { ...m, fastFoodOrderId: "f01" } : m)),
    }));
    expect(buildGroceryList(eatingOut, week, {}, TARGET).some((i) => i.key === chicken.key)).toBe(false);
    expect(buildGroceryList(plan, week + 1, checks, TARGET).some((i) => i.checked)).toBe(false);
  });
  it("covers only days 29–30 in week 5", () => {
    const ids = new Set(plan.slice(28).flatMap((d) => d.meals.map((m) => m.mealId)));
    expect(buildGroceryList(plan, 4, {}, TARGET).flatMap((i) => i.mealIds).every((id) => ids.has(id))).toBe(true);
  });
  it("keeps unified grocery units and tidies 5.3 oz yogurt cups", () => {
    const week = plan.findIndex((d) => d.meals.some((m) => m.mealId === "m20")) / 7 | 0;
    const list = buildGroceryList(plan, week, {}, TARGET);
    for (const name of ["Plain nonfat Greek yogurt", "Shredded cheese", "Salsa"]) {
      expect(list.filter((i) => i.name === name).length).toBeLessThanOrEqual(1);
    }
    const yogurt = list.find((i) => i.name === "Plain nonfat Greek yogurt");
    if (yogurt) expect(yogurt).toMatchObject({ unit: "cup", key: "plain nonfat greek yogurt|cup" });
    const cheese = list.find((i) => i.name === "Shredded cheese");
    if (cheese) expect(["tbsp", "cup"]).toContain(cheese.unit);
    const salsa = list.find((i) => i.name === "Salsa");
    if (salsa) expect(["tbsp", "cup"]).toContain(salsa.unit);

    const cups = list.find((i) => i.key === "greek yogurt cup (5.3 oz)|count")!;
    expect(cups).toMatchObject({ name: "Greek yogurt (5.3 oz)", unit: "count" });
    expect(Number.isInteger(cups.qty)).toBe(true);
    expect(`${cups.name} ${formatQty(cups.qty, cups.unit)}`).toMatch(/^Greek yogurt \(5\.3 oz\) \d+$/);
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
  it("keeps a salsa item checked from its unified unit key", () => {
    const week = plan.findIndex((d) => d.meals.some((m) => getMeal(m.mealId).ingredients.some((i) => i.name === "Salsa"))) / 7 | 0;
    const salsa = buildGroceryList(plan, week, {}, TARGET).find((i) => i.name === "Salsa");
    expect(salsa).toBeDefined();
    const tbspChecked = buildGroceryList(plan, week, { [`${week}:salsa|tbsp`]: true }, TARGET);
    const cupChecked = buildGroceryList(plan, week, { [`${week}:salsa|cup`]: true }, TARGET);
    if (salsa!.unit === "cup") {
      expect(cupChecked.find((i) => i.name === "Salsa")?.checked).toBe(true);
      expect(tbspChecked.find((i) => i.name === "Salsa")?.checked).toBe(true);
    } else {
      expect(tbspChecked.find((i) => i.name === "Salsa")?.checked).toBe(true);
    }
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

  it.each(DIETS)("%s: a swap stays at or under target (+75) and leaves other meals alone", (dietPreference) => {
    for (const target of [1350, 1630, 2400])
      for (const day of generatePlan({ dietPreference, mealsPerDay: 3, startDate: "2027-01-01" }))
        for (const { slot } of day.meals) {
          const next = findSwap(day, slot, { dietPreference });
          if (!next) continue;
          const swapped = { ...day, meals: day.meals.map((m) => (m.slot === slot ? { ...m, mealId: next.id } : m)) };
          expect(kcal(swapped, target)).toBeLessThanOrEqual(target + 75);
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

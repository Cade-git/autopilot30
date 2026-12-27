import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CALORIE_FLOOR, calcTargets } from "@/lib/calc";
import { computeDayMacros, computeEatenMacros } from "@/lib/logic";
import { isLoggedFood } from "@/lib/logic/loggedFood";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { generatePlan, getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { raiseProtein } from "@/lib/protein";
import { ateOutError, rebalance, rebalanceNote, undoAteOut } from "@/lib/rebalance";
import type { DailyPlan, MealSlot } from "@/lib/types";

const PEOPLE = (["female", "male"] as const).flatMap((sex) => (["standard", "vegetarian"] as const).flatMap((dietPreference) => ([2, 3] as const).map((mealsPerDay) => {
  const profile = {
    sex, dietPreference, mealsPerDay, age: 38, heightCm: sex === "male" ? 180 : 165, startWeightKg: sex === "male" ? 100 : 82, goalWeightKg: sex === "male" ? 85 : 68,
    activityLevel: "light" as const, startDate: "2027-01-01",
  };
  const targets = calcTargets(profile);
  return { ...profile, targets, plan: raiseProtein(generatePlan(profile), profile, targets) };
})));
const eat = (day: DailyPlan, ...slots: MealSlot[]): DailyPlan => ({ ...day, meals: day.meals.map((m) => (slots.includes(m.slot) ? { ...m, eaten: true } : m)) });
const she = PEOPLE.find((p) => p.sex === "female" && p.dietPreference === "standard" && p.mealsPerDay === 3)!;

describe("I ate out", () => {
  it("lands every kind of day on target when the remaining meals allow it", () => {
    let onTarget = 0;
    let days = 0;
    for (const { plan, targets, sex } of PEOPLE) for (const full of plan) for (const calories of [350, 600, 900, 1400, 2500]) {
      days++;
      const day = full.meals.some((m) => m.slot === "breakfast") ? eat(full, "breakfast") : full;
      const base = dayPortions(day, targets.calorieTarget);
      const r = rebalance(day, [], targets, { calories, proteinG: 30, slot: "lunch" }, "x");
      const atSmallest = r.changes.every((c) => c.to === Math.ceil(c.from * 2) / 4);
      const atBiggest = r.changes.every((c) => c.to === Math.floor(c.from * 6) / 4);
      // Below the target only with every meal at its biggest, and never under what is safe without saying so.
      if (r.calories < targets.calorieTarget - 0.01) expect(atBiggest).toBe(true);
      if (r.calories < CALORIE_FLOOR[sex] - 100) expect(rebalanceNote(r, targets)).toContain("Add a snack");
      if (r.calories > targets.calorieTarget + 250) expect(atSmallest).toBe(true);
      if (Math.abs(r.calories - targets.calorieTarget) <= 120) onTarget++;
      for (const c of r.changes) {
        expect(c.from).toBe(base[c.slot].portion);
        expect(c.to).toBeGreaterThanOrEqual(c.from / 2); // no meal is skipped
        expect(c.to).toBeLessThanOrEqual(c.from * 1.5);
        expect(c.to % 0.25).toBe(0);
      }
      const total = r.changes.reduce((sum, c) => sum + c.to * getMeal(r.day.meals.find((m) => m.slot === c.slot)!.mealId).calories, calories);
      const breakfast = day.meals.find((m) => m.slot === "breakfast");
      expect(r.calories).toBeCloseTo(total + (breakfast ? base.breakfast.portion * getMeal(breakfast.mealId).calories : 0), 5);
    }
    expect(onTarget / days).toBeGreaterThan(0.4); // 2,500 kcal at lunch can't fit any day
  });

  it("gets at least as much protein as shrinking every meal alike", () => {
    const day = eat(she.plan[0], "breakfast");
    const r = rebalance(day, [], she.targets, { calories: 700, proteinG: 15, slot: "lunch" }, "x");
    const base = dayPortions(day, she.targets.calorieTarget);
    const rest = r.changes.map((c) => ({ ...c, meal: getMeal(day.meals.find((m) => m.slot === c.slot)!.mealId) }));
    const fixed = 700 + base.breakfast.portion * getMeal(day.meals.find((m) => m.slot === "breakfast")!.mealId).calories;
    const even = (she.targets.calorieTarget - fixed) / rest.reduce((sum, c) => sum + c.from * c.meal.calories, 0);
    const proteinWhen = (size: (c: (typeof rest)[number]) => number) => rest.reduce((sum, c) => sum + size(c) * c.meal.proteinG, 0);
    expect(proteinWhen((c) => c.to)).toBeGreaterThanOrEqual(proteinWhen((c) => c.from * even) - 1);
  });

  it("ticks the replaced meal off, counts the real one, and keeps sizes while the day goes on", () => {
    const day = eat(she.plan[3], "breakfast");
    const r = rebalance(day, [], she.targets, { calories: 1100, proteinG: 40, slot: "lunch" }, "x");
    expect(day.meals.find((m) => m.slot === "lunch")!.eaten).toBe(false); // the input is untouched
    expect(r.day.meals.find((m) => m.slot === "lunch")!.eaten).toBe(true);
    const sizes = dayPortions(r.day, she.targets.calorieTarget, r.foods);
    const evening = eat(r.day, "dinner", "snack");
    expect(dayPortions(evening, she.targets.calorieTarget, r.foods)).toEqual(sizes);
    // Everything eaten adds up to exactly what was promised, without the planned lunch.
    expect(computeEatenMacros(evening, she.targets.calorieTarget, r.foods).calories).toBeCloseTo(r.calories, 5);
    expect(computeDayMacros(evening, she.targets.calorieTarget, r.foods).proteinG).toBeCloseTo(r.proteinG, 5);
    expect(rebalance(day, [], she.targets, { calories: 1100, proteinG: 40, slot: "lunch" }, "x")).toEqual(r);
  });

  it("handles a second meal out, an extra one, and a day that is already over", () => {
    const { targets } = she;
    const first = rebalance(eat(she.plan[5], "breakfast"), [], targets, { calories: 1000, proteinG: 30, slot: "lunch" }, "a");
    const second = rebalance(first.day, first.foods, targets, { calories: 500, proteinG: 20 }, "b");
    expect(second.foods.filter((f) => f.offPlan?.kcal)).toHaveLength(1);
    expect(second.changes.map((c) => c.from)).toEqual(first.changes.map((c) => c.to));
    expect(second.changes.every((c, i) => c.to <= first.changes[i].to)).toBe(true);
    const over = rebalance(eat(second.day, "dinner", "snack"), second.foods, targets, { calories: 600, proteinG: 20 }, "c");
    expect(over.changes).toEqual([]);
    expect(rebalanceNote(over, targets)).toMatch(/^All logged. Tomorrow's plan stays the same/);
    for (const f of over.foods) expect(isLoggedFood(JSON.parse(JSON.stringify(f)))).toBe(true);
  });

  it("can be undone completely", () => {
    const { targets } = she;
    const day = eat(she.plan[7], "breakfast");
    const r = rebalance(day, [], targets, { calories: 900, proteinG: 30, slot: "dinner" }, "a");
    expect(undoAteOut(r.day, r.foods, targets, "a")).toEqual({ day, foods: [] });
    const two = rebalance(r.day, r.foods, targets, { calories: 400, proteinG: 10 }, "b");
    const back = undoAteOut(two.day, two.foods, targets, "b");
    expect(dayPortions(back.day, targets.calorieTarget, back.foods)).toEqual(dayPortions(r.day, targets.calorieTarget, r.foods));
  });

  it("never scolds and never asks anyone to make up for it", () => {
    const { targets } = she;
    for (const calories of [20, 400, 900, 1800, 5000]) {
      const note = rebalanceNote(rebalance(she.plan[0], [], targets, { calories, proteinG: 5, slot: "lunch" }, "x"), targets);
      expect(note).not.toMatch(/over|cheat|bad|too much|burn|skip|guilt|—/i);
    }
  });

  it("is the same engine for a listed order: named after it, and undone the same way", () => {
    const order = FAST_FOOD[0];
    const day = eat(she.plan[4], "breakfast");
    const r = rebalance(day, [], she.targets, { calories: order.calories, proteinG: order.proteinG, slot: "lunch", name: order.chain }, "o1");
    const typed = rebalance(day, [], she.targets, { calories: order.calories, proteinG: order.proteinG, slot: "lunch" }, "o1");
    expect(r.foods[0].name).toBe(order.chain);
    expect(r.changes).toEqual(typed.changes);
    expect(undoAteOut(r.day, r.foods, she.targets, "o1")).toEqual({ day, foods: [] });
    expect(FAST_FOOD.every((o) => `${o.chain}: ${o.order}`.slice(0, 120).length > 0)).toBe(true);
    // One way in on Today, and both screens log through the engine.
    const read = (f: string) => readFileSync(f, "utf8");
    expect(read("app/today/page.tsx")).not.toContain("I ate out");
    for (const f of ["app/today/page.tsx", "components/meals/EatingOutRescue.tsx"]) expect(read(f)).toContain("app.logAteOut(");
  });
  it("refuses numbers that can't be right", () => {
    expect(ateOutError({ calories: 800, proteinG: 35 })).toBeNull();
    for (const calories of [null, 0, 19, 5001]) expect(ateOutError({ calories, proteinG: 1 })?.calories).toBeTruthy();
    for (const proteinG of [null, -1, 401, 230]) expect(ateOutError({ calories: 800, proteinG })?.proteinG).toBeTruthy();
    const food = rebalance(she.plan[0], [], she.targets, { calories: 800, proteinG: 35, slot: "lunch" }, "x").foods[0];
    for (const offPlan of [null, 1, { slot: "brunch" }, { kcal: { dinner: -1 } }, { kcal: { dinner: "5" } }, { kcal: { x: 5 } }]) expect(isLoggedFood({ ...food, offPlan })).toBe(false);
  });
});

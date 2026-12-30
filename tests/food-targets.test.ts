import { withoutBatch } from "@/lib/batch";
import { describe, expect, it } from "vitest";
import { ESTIMATES } from "@/lib/offPlan";
import { calcTargets, CALORIE_FLOOR, goalOf, lowestCalories } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { FAST_FOOD, getFastFood } from "@/lib/data/library";
import { addDays } from "@/lib/dates";
import { DEMO_PROFILE_ID } from "@/lib/demo";
import { proteinPer100, rankEatingOutOrders, searchOrders } from "@/lib/eatingOut";
import { buildGroceryList } from "@/lib/groceries";
import { addToThisWeek, ateSomethingElse, planEatingOut, roomFor } from "@/lib/kitchen";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { getMeal, setCustomMeals } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { dayKcal } from "@/lib/rebalance";
import { recheckTargets, whyNewTargets } from "@/lib/recheck";
import { recipeLinkIn } from "@/lib/recipeImport";
import type { Targets } from "@/lib/types";
import { lbToKg } from "@/lib/units";
import type { AppState, BodyInputLike, DietPreference } from "./foodState";
import { START, person } from "./foodState";

const at = (n: number) => addDays(START, n - 1);

describe("goal from the two weights", () => {
  const body = (startLb: number, goalLb: number): BodyInputLike => ({ sex: "female", age: 35, heightCm: 165, startWeightKg: lbToKg(startLb), goalWeightKg: lbToKg(goalLb), activityLevel: "light" });
  it("maintains within about 3 lb, and loses or gains beyond that", () => {
    expect([[180, 155], [180, 178], [180, 177], [180, 176], [140, 143], [140, 150]].map(([a, b]) => goalOf(body(a, b)))).toEqual(["lose", "maintain", "maintain", "lose", "maintain", "gain"]);
  });
  it("feeds each goal: a safe cut, maintenance, or a modest surplus", () => {
    const [lose, stay, gain] = [calcTargets(body(150, 130)), calcTargets(body(150, 150)), calcTargets(body(150, 160))];
    expect(lose.calorieTarget).toBeLessThan(lose.tdee);
    expect(lose.calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
    expect(lose.calorieTarget).toBeGreaterThanOrEqual(lowestCalories(body(150, 130)));
    expect(Math.abs(stay.calorieTarget - stay.tdee)).toBeLessThanOrEqual(5);
    expect(gain.calorieTarget - gain.tdee).toBeGreaterThan(100);
    expect(gain.calorieTarget - gain.tdee).toBeLessThanOrEqual(305);
  });
  it("gives a maintenance plan bigger plates of the same food", () => {
    const kcal = (goalLb: number) => { const s = person({ goalLb }); return dayKcal(s.plan[0], s.targets!.calorieTarget); };
    expect(kcal(180)).toBeGreaterThan(kcal(155) + 250);
  });
});

describe("eating something else", () => {
  it("keeps the day within its calories whenever there is room", () => {
    for (const style of ["everything", "beef_lover", "chicken_lover", "vegetarian"] as DietPreference[]) {
      for (const order of [...ESTIMATES, ...FAST_FOOD.filter((o) => style !== "vegetarian" || o.vegetarian)]) {
        const s = person({ style });
        const next = ateSomethingElse(s, START, "lunch", { orderId: order.id });
        const day = next.plan[0];
        const lunch = day.meals.find((m) => m.slot === "lunch")!;
        expect(lunch).toMatchObject({ eaten: true, fastFoodOrderId: order.id });
        // Within the 75 kcal every day may be off by, so a meal isn't changed for less.
        expect(dayKcal(day, s.targets!.calorieTarget), `${style} ${order.id}`).toBeLessThanOrEqual(s.targets!.calorieTarget + 75);
        expect(day.meals).toHaveLength(s.plan[0].meals.length);
        const meals = (plan: typeof s.plan) => plan.slice(1).map((d) => ({ ...d, meals: d.meals.map(withoutBatch) }));
        expect(meals(next.plan)).toEqual(meals(s.plan)); // tomorrow pays for nothing
      }
    }
  }, 60_000);
  it("leaves eaten meals alone, and going back gives the planned day again", () => {
    let s = person();
    const breakfast = s.plan[0].meals.find((m) => m.slot === "breakfast")!;
    s = { ...s, plan: s.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => (m === breakfast ? { ...m, eaten: true } : m)) })) };
    const away = planEatingOut(s, START, "dinner", FAST_FOOD[0].id);
    expect(away.plan[0].meals.find((m) => m.slot === "breakfast")).toMatchObject({ mealId: breakfast.mealId, eaten: true });
    const back = planEatingOut(away, START, "dinner", undefined);
    expect(back.plan[0].meals.find((m) => m.slot === "dinner")!.fastFoodOrderId).toBeUndefined();
    expect(dayKcal(back.plan[0], s.targets!.calorieTarget)).toBeLessThanOrEqual(s.targets!.calorieTarget + 60);
  });
  it("has three quick sizes that are never stored in the library", () => {
    expect(ESTIMATES.map((e) => e.id)).toEqual(["est_small", "est_medium", "est_large"]);
    expect(ESTIMATES.map((e) => e.calories)).toEqual([...ESTIMATES.map((e) => e.calories)].sort((a, b) => a - b));
    expect(FAST_FOOD.some((o) => o.id.startsWith("est_"))).toBe(false);
    expect(getFastFood("est_medium")).toBe(ESTIMATES[1]);
  });
});

describe("the fast food cheat code", () => {
  const budget = { remainingCalories: 520, remainingProteinG: 40 };
  it("finds a chain however it is typed", () => {
    const rows = rankEatingOutOrders("everything", [], budget);
    for (const [typed, chain] of [["mcdonalds", "McDonald's"], ["chick fil a", "Chick-fil-A"], ["PANERA", "Panera Bread"], ["taco bell", "Taco Bell"]]) {
      const found = searchOrders(rows, typed);
      expect(found.length, typed).toBeGreaterThan(0);
      expect(found.every((r) => r.order.chain === chain), typed).toBe(true);
    }
    expect(searchOrders(rows, "")).toHaveLength(rows.length);
    expect(searchOrders(rows, "zzz")).toEqual([]);
  });
  it("puts what fits today first, and shows only what somebody eats", () => {
    const rows = rankEatingOutOrders("everything", [], budget);
    const firstOver = rows.findIndex((r) => !r.fitsBudget);
    expect(rows.slice(0, firstOver).every((r) => r.order.calories <= 520)).toBe(true);
    expect(rows.slice(firstOver).every((r) => r.order.calories > 520)).toBe(true);
    expect(rankEatingOutOrders("vegetarian", [], budget).every((r) => r.order.vegetarian)).toBe(true);
    expect(rankEatingOutOrders("everything", ["pork"], budget).some((r) => r.order.containsPork)).toBe(false);
    expect(rankEatingOutOrders("everything", ["fish_seafood"], budget).some((r) => r.order.containsSeafood)).toBe(false);
    expect(proteinPer100({ calories: 200, proteinG: 25 })).toBe(12.5);
  });
  it("knows what is left for one meal", () => {
    const s = person();
    const room = roomFor(s, START, "lunch");
    expect(room.remainingCalories).toBeGreaterThan(300);
    expect(room.remainingCalories).toBeLessThan(s.targets!.calorieTarget);
  });
});

describe("from a link to the plan", () => {
  const [recipe] = normalizeCustomRecipes([{
    id: "cr-00000001", title: "Grandma's stew", slot: "dinner", servings: 4, prepMinutes: 30, calories: 520, proteinG: 38, carbs: 40, fat: 20, fiber: 6, source: "website", portionMultiplier: 1,
    ingredients: [{ name: "parsnips", qty: 4, unit: "count", aisle: "produce" }, { name: "boneless chicken breast", qty: 1.5, unit: "lb", aisle: "meat_deli" }], steps: ["Cook."],
    createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  }]);
  it("recognizes a recipe link and nothing else", () => {
    expect(recipeLinkIn("Look! https://example.com/best-stew")).toContain("https://example.com/best-stew");
    for (const text of ["", "stew", "javascript:alert(1)", "file:///etc/passwd"]) expect(recipeLinkIn(text), text).toBeFalsy();
  });
  it("adds a recipe to the week in one tap, once, and always shops for it", () => {
    const s: AppState = { ...person(), customRecipes: [recipe] };
    setCustomMeals([recipe]);
    const added = addToThisWeek(s, recipe.id, START);
    if (!added || !("state" in added)) throw new Error("not added");
    expect(added.date).toBe(at(2)); // time to shop first
    const day = added.state.plan.find((d) => d.date === added.date)!;
    expect(day.meals.find((m) => m.slot === added.slot)!.mealId).toBe(recipe.id);
    const names = buildGroceryList(added.state.plan, 0, {}, () => s.targets!.calorieTarget).map((i) => i.name.toLowerCase());
    expect(names.some((n) => n.includes("parsnip"))).toBe(true);
    expect(addToThisWeek(added.state, recipe.id, START)).toEqual({ already: added.date });
    setCustomMeals([]);
  });
});

describe("new targets by themselves", () => {
  const weighed = (lbs: Record<number, number>, change: Parameters<typeof person>[0] = {}): AppState => {
    const s = person(change);
    return { ...s, logs: Object.fromEntries(Object.entries(lbs).map(([day, lb]) => [at(Number(day)), { date: at(Number(day)), stepsDone: false, weightKg: lbToKg(lb) }])) };
  };
  it("waits 14 days and needs a weigh-in", () => {
    const s = weighed({ 1: 180, 8: 176, 13: 172 });
    expect(recheckTargets(s, at(13))).toBe(s);
    const none = person();
    expect(recheckTargets(none, at(15))).toBe(none);
  });
  it("uses the scale, tells why, and never goes under the floors or the pace caps", () => {
    const s = weighed({ 1: 180, 8: 176, 14: 171 });
    const next = recheckTargets(s, at(15));
    expect(next).not.toBe(s);
    const card = next.settings.newTargets!;
    expect(card.on).toBe(at(15));
    expect(Math.round(card.kg! / 0.45359237)).toBeLessThanOrEqual(176);
    expect(whyNewTargets(card, "imperial").length).toBeGreaterThan(20);
    expect(card.after.calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
    const kcal = (state: AppState, day: number) => targetsOn(state as AppState & { targets: Targets }, at(day)).calorieTarget;
    // Today keeps its targets. Tomorrow starts the new ones. Doing it twice changes nothing more.
    expect(kcal(next, 15)).toBe(kcal(s, 15));
    expect(kcal(next, 16)).toBe(card.after.calorieTarget);
    expect(recheckTargets(next, at(15))).toBe(next);
    expect(recheckTargets(next, at(20))).toBe(next);
  });
  it("holds the floors for a small person on a long plateau", () => {
    let s = weighed({ 1: 125, 8: 125, 14: 125, 21: 125, 28: 125 }, { startLb: 125, goalLb: 115 });
    for (let day = 15; day <= 30; day++) s = recheckTargets(s, at(day));
    expect(targetsOn(s as AppState & { targets: Targets }, at(31)).calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR.female);
  });
  describe.each([
    ["losing", { startLb: 125, goalLb: 115 }, [125, 125, 125]],
    ["maintaining", { startLb: 120, goalLb: 120 }, [120, 117, 114]],
    ["gaining", { startLb: 112, goalLb: 125 }, [112, 110, 108]],
  ] as const)("every automatic change keeps to the floor: %s", (goal, body, [first, middle, last]) => {
    // Far below anything we would set, as if many earlier changes had taken calories off.
    const low = (day: number): AppState => {
      const s = weighed({ 1: first, 2: first, 3: first, 4: first, 8: middle, 9: middle, 10: middle, 11: middle, [day - 1]: last }, body);
      return { ...s, targets: { ...s.targets!, calorieTarget: 900 } };
    };
    it.each([15, 31])("day %i", (day) => {
      const s = low(day);
      expect(goalOf(s.profile!)).toBe({ losing: "lose", maintaining: "maintain", gaining: "gain" }[goal]);
      const next = recheckTargets(s, at(day));
      expect(next).not.toBe(s);
      const card = next.settings.newTargets!;
      const floor = goal === "losing" ? lowestCalories({ ...s.profile!, startWeightKg: card.kg! }) : CALORIE_FLOOR[s.profile!.sex];
      expect(card.after.calorieTarget).toBeGreaterThanOrEqual(floor);
      expect(targetsOn(next as AppState & { targets: Targets }, at(day + 1)).calorieTarget).toBe(card.after.calorieTarget);
    });
  });
  it("starts a new month with fresh targets and never asks for the weight again", () => {
    const s = weighed({ 1: 180, 10: 177, 20: 174, 29: 172 });
    const next = recheckTargets(s, at(31));
    expect(next.cycleNumber).toBe(2);
    expect(next.profile!.startWeightKg).toBeCloseTo(lbToKg(172), 0);
    expect(next.settings.newTargets).toBeTruthy();
    expect(next.logs).toEqual(s.logs);
  });
  it("leaves the demo alone", () => {
    const real = weighed({ 1: 180, 8: 176, 14: 171 });
    const demo: AppState = { ...real, profile: { ...real.profile!, id: DEMO_PROFILE_ID } };
    expect(recheckTargets(demo, at(15))).toBe(demo);
  });
});

describe("portions", () => {
  it("never leave quarter servings", () => {
    const s = person();
    for (const day of s.plan) for (const m of day.meals) expect((dayPortions(day, s.targets!.calorieTarget)[m.slot].portion * getMeal(m.mealId).calories) > 0).toBe(true);
  });
});

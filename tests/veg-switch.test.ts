import { beforeEach, describe, expect, it } from "vitest";
import { GET as shareLink } from "@/app/meals/import/share/route";
import { applyLocalQuiz, rebuildUpcomingPlan } from "@/lib/demoPlan";
import { isMeatless } from "@/lib/eatingStyle";
import { buildGroceryList } from "@/lib/groceries";
import { ateSomethingElse, putMeal, setEaten, undoOffPlan } from "@/lib/kitchen";
import { fitsSlot, getMeal, mealsForPlan } from "@/lib/plan";
import { resetProblem } from "@/lib/resetProblem";
import { emptyState } from "@/lib/state";
import { toEntries } from "@/lib/sync";
import { hasPendingSync } from "@/lib/syncSend";
import type { AppState, MealSlot } from "@/lib/types";

const START = "2027-02-01";
const ANSWERS = {
  units: "imperial", sex: "female", age: 35, heightCm: 165, startWeightKg: 85, goalWeightKg: 75,
  pace: "steady", activityLevel: "light", mealsPerDay: 3, dietPreference: "everything",
} as const;
const made = (s: AppState | string): AppState => { if (typeof s === "string") throw new Error(s); return s; };
const person = () => made(applyLocalQuiz(emptyState(), ANSWERS, START, false, "user-1"));
const goVegetarian = (s: AppState) => made(rebuildUpcomingPlan(s, START, { ...s.profile!, dietPreference: "vegetarian" }));
const meatOn = (s: AppState) => s.plan.flatMap((d) => d.meals.filter((m) => !m.eaten && !isMeatless(getMeal(m.mealId))).map((m) => `day ${d.dayNumber} ${getMeal(m.mealId).name}`));
const groceries = (s: AppState) => buildGroceryList(s.plan, 0, s.groceryChecks, () => s.targets!.calorieTarget, { stock: s.stock ?? {}, today: START }).map((i) => i.name.toLowerCase());
const chicken = (slot: MealSlot, not: string[] = []) => mealsForPlan([]).find((m) => m.protein === "chicken" && fitsSlot(m, slot) && !not.includes(m.id))!.id;
const day1 = (s: AppState, slot: MealSlot) => s.plan[0].meals.find((m) => m.slot === slot)!;

describe("switching an existing plan to vegetarian", () => {
  let s: AppState;
  beforeEach(() => { s = person(); });

  it("takes swapped-in meat off Day 1 and off the grocery list", () => {
    const lunch = chicken("lunch"), dinner = chicken("dinner", [lunch]);
    s = putMeal(putMeal(s, START, "lunch", lunch), START, "dinner", dinner);
    expect(day1(s, "dinner")).toMatchObject({ mealId: dinner });
    const next = goVegetarian(s);
    expect(meatOn(next)).toEqual([]);
    expect(next.plan[0].meals.every((m) => isMeatless(getMeal(m.originalMealId)))).toBe(true);
    expect(groceries(next).filter((name) => /chicken|beef|turkey|pork|shrimp|salmon|bacon/.test(name))).toEqual([]);
    expect(new Set(next.plan[0].meals.map((m) => m.mealId)).size).toBe(next.plan[0].meals.length);
  });

  it("keeps what was already eaten, and doesn't ask them to buy it", () => {
    s = setEaten(putMeal(s, START, "breakfast", day1(s, "breakfast").mealId), START, "breakfast", true);
    const ate = day1(s, "breakfast").mealId;
    const next = goVegetarian(s);
    expect(day1(next, "breakfast")).toMatchObject({ mealId: ate, eaten: true });
    expect(meatOn(next)).toEqual([]);
    expect(groceries(next).filter((name) => /chicken|beef|turkey|pork|shrimp|bacon/.test(name))).toEqual([]);
  });

  it("keeps a vegetarian swap, and brings no meat back when a swap or an order is undone", () => {
    const veg = mealsForPlan([]).find((m) => isMeatless(m) && fitsSlot(m, "dinner") && !s.plan[0].meals.some((x) => x.mealId === m.id))!.id;
    const next = goVegetarian(ateSomethingElse(putMeal(s, START, "dinner", veg), START, "lunch", { orderId: "est_medium" }));
    expect(day1(next, "dinner").mealId).toBe(veg);
    expect(isMeatless(getMeal(day1(next, "dinner").originalMealId))).toBe(true);
    expect(meatOn(undoOffPlan(next, START, "lunch"))).toEqual([]);
  });

  it("changes a swapped meal when they start to avoid its food, but not on an ordinary rebuild", () => {
    const dinner = chicken("dinner");
    s = putMeal(s, START, "dinner", dinner);
    expect(day1(made(rebuildUpcomingPlan(s, START, s.profile!)), "dinner").mealId).toBe(dinner);
    expect(day1(made(rebuildUpcomingPlan(s, START, s.profile!, { foodDislikes: ["chicken"], foodLikes: [] })), "dinner").mealId).not.toBe(dinner);
  });
});

describe("small live fixes", () => {
  it("fills in a link shared to /meals/import/share, and nothing else", () => {
    const to = (query: string) => shareLink(new Request(`https://x.test/meals/import/share${query}`)).headers.get("location");
    expect(to(`?url=${encodeURIComponent("https://food.example/soup?a=1&b=2")}`)).toBe(`/meals/import?url=${encodeURIComponent("https://food.example/soup?a=1&b=2")}`);
    expect(to(`?text=${encodeURIComponent("Try this https://food.example/soup")}`)).toContain("food.example%2Fsoup");
    for (const bad of ["", "?url=", "?url=javascript:alert(1)", "?url=//evil"]) expect(to(bad), bad).toBe("/meals/import");
  });

  it("calls a sync finished when only entries the database can't take yet are left", () => {
    const s = { ...person(), access: "paid" as const };
    const saved = { ...toEntries(s) };
    delete saved.waterUnit;
    expect(hasPendingSync(saved, s)).toBe(true);
    expect(hasPendingSync(saved, s, new Set(["waterUnit"]))).toBe(false);
  });

  it("never says a reset link is on its way when it isn't", () => {
    for (const code of ["slow_down", "email_busy", "email_failed", "try_again", undefined]) expect(resetProblem(code)).not.toMatch(/^(?!.*no link).*on its way/);
    expect(resetProblem("email_failed")).toContain("no link is on its way");
  });
});

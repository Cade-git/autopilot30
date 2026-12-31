import { describe, expect, it } from "vitest";
import { mealNow } from "@/lib/mealNow";
import type { AppState, MealSlot } from "@/lib/types";
import { person, START } from "./foodState";

const eat = (state: AppState, ...slots: MealSlot[]): AppState => ({ ...state, plan: state.plan.map((d) => (d.date === START ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: slots.includes(m.slot) })) } : d)) });
const day = (state: AppState) => state.plan.find((d) => d.date === START)!;
const ALL: MealSlot[] = ["breakfast", "lunch", "snack", "dinner"];

describe("the meal for this time of day", () => {
  const at = (hour: number | null, ...slots: MealSlot[]) => mealNow(day(eat(person(), ...slots)), hour)?.slot;

  it("is breakfast in the morning, lunch from 11, and dinner from 4 PM, with nothing ticked", () => {
    expect([0, 7, 10].map((h) => at(h))).toEqual(["breakfast", "breakfast", "breakfast"]);
    expect([11, 13, 15].map((h) => at(h))).toEqual(["lunch", "lunch", "lunch"]);
    expect([16, 19, 23].map((h) => at(h))).toEqual(["dinner", "dinner", "dinner"]);
  });

  it("goes on to what is left once that meal is eaten, and to a skipped one last", () => {
    expect(at(8, "breakfast")).toBe("lunch");
    expect(at(12, "lunch")).not.toBe("breakfast");
    expect(at(18, "lunch", "snack", "dinner")).toBe("breakfast");
    expect(at(18, ...ALL)).toBeUndefined();
  });

  it("is the first one not eaten on any other day", () => {
    expect(at(null)).toBe("breakfast");
    expect(at(null, "breakfast")).toBe("lunch");
  });
});

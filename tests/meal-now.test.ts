import { describe, expect, it } from "vitest";
import { mealClock } from "@/components/today/useMealHour";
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

describe("when Today looks at the clock", () => {
  const phone = (time: string) => {
    let now = new Date(`2026-12-31T${time}`);
    return { now: () => now, at: (later: string) => { now = new Date(later.length > 5 ? later : `2026-12-31T${later}`); } };
  };

  it("reads it again after half an hour away, and not for a moment in another app", () => {
    const time = phone("10:50");
    const clock = mealClock(time.now);
    expect(clock.back().hour).toBe(10);
    clock.leave(); time.at("11:10");
    expect(clock.back().hour).toBe(10);
    clock.leave(); time.at("11:45");
    expect(clock.back().hour).toBe(11);
  });

  it("counts a Today drawn out of sight as away, until it is first looked at", () => {
    const time = phone("10:00");
    const evening = mealClock(time.now); // Made as Today is left for Groceries.
    time.at("18:00");
    expect(evening.back()).toEqual({ date: "2026-12-31", hour: 18 });
    const tomorrow = mealClock(time.now);
    time.at("2027-01-01T08:00");
    expect(tomorrow.back()).toEqual({ date: "2027-01-01", hour: 8 });
  });
});

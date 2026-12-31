import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayDoneBanner } from "@/components/today/DayDoneBanner";
import { dayDone } from "@/lib/dayDone";
import { getMeal } from "@/lib/plan";
import { dayChecklist, streak } from "@/lib/progress";
import type { AppState, MealSlot } from "@/lib/types";
import { person, START } from "./foodState";

const eat = (state: AppState, ...slots: MealSlot[]): AppState => ({ ...state, plan: state.plan.map((d) => (d.date === START ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: slots.includes(m.slot) })) } : d)) });
const day = (state: AppState) => state.plan.find((d) => d.date === START)!;
const ALL: MealSlot[] = ["breakfast", "lunch", "snack", "dinner"];

describe("a finish when the last meal is ticked", () => {
  it("says what tomorrow brings without waiting for the steps, and does not call the day complete", () => {
    const state = eat(person(), ...ALL);
    const done = dayDone(state, day(state), START)!;
    expect(done.title).toBeUndefined();
    expect(done.complete).toBe(false);
    expect(done.next).toMatch(/^Tomorrow('s lunch is already made|\ starts with .+)\.$/);
    const html = renderToStaticMarkup(createElement(DayDoneBanner, { done }));
    expect(html).toContain("Tomorrow");
    expect(html).not.toMatch(/complete/i);
    // Nothing that counts days has changed its mind.
    expect(dayChecklist(day(state), undefined).complete).toBe(false);
    expect(streak(state.plan, state.logs, START)).toBe(0);
  });

  it("is quiet before the last meal, on a day gone by, and keeps the full words once the steps are in", () => {
    const state = eat(person(), "breakfast", "lunch", "dinner");
    expect(dayDone(state, day(state), START)).toBeNull();
    const all = eat(person(), ...ALL);
    expect(dayDone(all, day(all), "2027-01-05")).toBeNull();
    const stepped = { ...all, logs: { [START]: { date: START, stepsDone: true } } } as AppState;
    expect(dayDone(stepped, day(stepped), START)?.title).toBe("Day 1 complete. EasyLean on.");
  });

  it("names tomorrow's real first meal when no lunch was cooked ahead", () => {
    const state = eat(person(), ...ALL);
    const plain = { ...state, plan: state.plan.map((d) => ({ ...d, meals: d.meals.map(({ batchRole: _, ...m }) => m) })) } as AppState;
    expect(dayDone(plain, day(plain), START)?.next).toBe(`Tomorrow starts with ${getMeal(plain.plan[1].meals[0].mealId).name}.`);
  });
});

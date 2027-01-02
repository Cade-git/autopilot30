import { describe, expect, it } from "vitest";
import { markBatches, withoutBatch } from "@/lib/batch";
import { calcTargets, CALORIE_FLOOR } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, rebuildUpcomingPlan, type DemoQuizAnswers } from "@/lib/demoPlan";
import { ateSomethingElse, planEatingOut, putMeal, setEaten, settlePlan, swapGroups, undoOffPlan } from "@/lib/kitchen";
import { computeDayMacros } from "@/lib/logic/macros";
import { isQuick, mealsForSlot } from "@/lib/mealPool";
import { ESTIMATES } from "@/lib/offPlan";
import { getMeal } from "@/lib/plan";
import { SWAP_DAY_KCAL_TOLERANCE } from "@/lib/portions";
import { swapOutSlow } from "@/lib/quickPlan";
import { newPerson } from "@/lib/household";
import { adoptDinners, fitHousehold, releaseDinners } from "@/lib/householdPlan";
import { emptyState } from "@/lib/state";
import type { AppState, MealSlot } from "@/lib/types";
import { lbToKg } from "@/lib/units";

/** The day QA found both misses on a plan that started then. */
const QA_START = "2026-12-29";

const woman = { sex: "female", age: 45, heightCm: 165.1, startWeightKg: lbToKg(180), goalWeightKg: lbToKg(160), activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, units: "imperial" } as const;
const man = { ...woman, sex: "male", age: 30, heightCm: 189, startWeightKg: lbToKg(235), goalWeightKg: lbToKg(205), activityLevel: "moderate" } as const;
const small = { ...woman, age: 60, heightCm: 157, startWeightKg: lbToKg(150), goalWeightKg: lbToKg(135) } as const;

interface Who { name: string; answers: DemoQuizAnswers; dislikes: string[]; target: number }
const PEOPLE: Who[] = [
  { name: "standard", answers: woman, dislikes: [], target: 1610 },
  { name: "vegetarian", answers: { ...woman, dietPreference: "vegetarian" }, dislikes: [], target: 1610 },
  { name: "gluten-free with dislikes", answers: woman, dislikes: ["gluten", "mushrooms", "fish_seafood"], target: 1610 },
  { name: "male", answers: man, dislikes: [], target: 2760 },
];

function made({ answers, dislikes }: Pick<Who, "answers" | "dislikes">, start = QA_START): AppState {
  const s = applyLocalQuiz(emptyState(), answers, start, false, "user-1", { foodDislikes: dislikes });
  if (typeof s === "string") throw new Error(s);
  return { ...s, access: "paid" };
}

/** The day's calories the way the Today screen adds them up. */
function off(s: AppState, date: string): number {
  const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets: s.targets! }, date);
  const kcal = computeDayMacros(s.plan.find((d) => d.date === date)!, calorieTarget, proteinFloorG).calories;
  expect(kcal, `${date} is under the calorie floor`).toBeGreaterThanOrEqual(CALORIE_FLOOR[s.profile!.sex]);
  return kcal - calorieTarget;
}
const inBand = (s: AppState, date: string, label: string) => expect(Math.abs(off(s, date)), `${label} ${date}: ${off(s, date)}`).toBeLessThanOrEqual(SWAP_DAY_KCAL_TOLERANCE);
const choices = (s: AppState, date: string, slot: MealSlot) => {
  const { have, one, rest } = swapGroups(s, date, slot, s.profile!.startDate);
  return [...have, ...one, ...rest].map((choice) => choice.meal.id);
};

describe.each(PEOPLE)("every day within 75 calories: $name", (who) => {
  it("has the target QA tested with", () => expect(calcTargets(who.answers).calorieTarget).toBe(who.target));

  it("on a fresh plan, for 45 start dates, on leftover days and without them", () => {
    let leftovers = 0;
    for (let n = 0; n < 45; n++) {
      const s = made(who, addDays(QA_START, n));
      expect(s.plan).toHaveLength(30);
      const single = { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map(withoutBatch) })) };
      for (const day of s.plan) {
        inBand(s, day.date, "fresh");
        inBand(single, day.date, "no leftovers");
        expect(off(s, day.date), day.date).toBeGreaterThanOrEqual(0);
        if (day.meals.some((m) => m.batchRole === "leftover")) leftovers++;
      }
      expect(markBatches(single.plan)).toEqual(s.plan);
    }
    expect(leftovers).toBeGreaterThan(100);
  });

  it("after swapping any meal, and after swapping them all", () => {
    const s = made(who);
    for (const { date, meals } of s.plan) {
      let all = s;
      for (const { slot } of meals) {
        for (const id of choices(s, date, slot)) inBand(putMeal(s, date, slot, id), date, `${slot} → ${id}`);
        const next = choices(all, date, slot)[0];
        if (next) all = putMeal(all, date, slot, next);
        inBand(all, date, `swapped up to ${slot}`);
      }
      // Swapping a dinner that was cooked for two changes tomorrow's lunch into an ordinary one.
      const tomorrow = s.plan.find((d) => d.date > date);
      if (tomorrow) inBand(all, tomorrow.date, "the day after");
    }
  });

  it("after I ate something else, a swap on top of that, and undo", () => {
    const s = made(who);
    for (const { date, meals } of s.plan) for (const { slot } of meals) for (const { id } of ESTIMATES) {
      const ate = ateSomethingElse(s, date, slot, { orderId: id });
      inBand(ate, date, `${slot} was ${id}`);
      for (const other of meals.filter((m) => m.slot !== slot)) {
        const meal = choices(ate, date, other.slot)[0];
        if (meal) inBand(putMeal(ate, date, other.slot, meal), date, `${slot} was ${id}, ${other.slot} → ${meal}`);
      }
      expect(undoOffPlan(ate, date, slot).plan).toEqual(s.plan);
      inBand(planEatingOut(s, date, slot, id), date, `${slot} out ${id}`);
    }
  });
});

describe("the days QA reported", () => {
  it("day 23 of the standard plan and day 7 of the vegetarian one", () => {
    const day23 = made(PEOPLE[0]);
    expect(day23.plan[22].meals.some((m) => m.batchRole === "leftover")).toBe(true);
    inBand(day23, day23.plan[22].date, "day 23");
    const day7 = made(PEOPLE[1]);
    expect(day7.plan[6].meals.some((m) => m.batchRole === "leftover")).toBe(false);
    inBand(day7, day7.plan[6].date, "day 7");
  });
});

describe("smaller plans", () => {
  it.each([["1,350", small], ["two meals a day", { ...woman, mealsPerDay: 2 }], ["1,350 with two meals", { ...small, mealsPerDay: 2 }]] as [string, DemoQuizAnswers][])("%s: fresh days fit, and so does every first swap", (_, answers) => {
    for (let n = 0; n < 8; n++) {
      const s = made({ answers, dislikes: [] }, addDays(QA_START, n));
      for (const day of s.plan) inBand(s, day.date, "fresh");
    }
    const s = made({ answers, dislikes: [] });
    for (const { date, meals } of s.plan) for (const { slot } of meals) for (const id of choices(s, date, slot)) inBand(putMeal(s, date, slot, id), date, `${slot} → ${id}`);
  });
});

describe("quick meals after I ate something else", () => {
  const slowLunch = (s: AppState) => mealsForSlot("lunch", s.profile!, []).find((m) => m.prepMinutes >= 40 && !isQuick(m))!;
  const withSlowLunch = () => {
    const s = made(PEOPLE[1]);
    const slow = slowLunch(s);
    return { slow, s: { ...s, plan: s.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => (m.slot === "lunch" ? { ...m, mealId: slow.id, originalMealId: slow.id } : m)) })) } };
  };
  const quickOn = (s: AppState) => {
    const next = rebuildUpcomingPlan(s, QA_START, { ...s.profile!, quickMeals: true });
    if (typeof next === "string") throw new Error(next);
    return swapOutSlow(next, QA_START);
  };
  const lunch = (s: AppState) => s.plan[0].meals.find((m) => m.slot === "lunch")!;

  it("keeps a slow meal that was really eaten, and the day still fits", () => {
    const { s, slow } = withSlowLunch();
    const next = quickOn(setEaten(s, QA_START, "lunch", true));
    expect(lunch(next)).toMatchObject({ mealId: slow.id, eaten: true });
    inBand(next, QA_START, "after quick meals");
  });
  it("doesn't bring the slow meal back when the off-plan meal is undone", () => {
    const { s, slow } = withSlowLunch();
    const quickLunches = mealsForSlot("lunch", { ...s.profile!, quickMeals: true }, []).map((m) => m.id);
    for (const { id } of ESTIMATES) {
      const next = quickOn(ateSomethingElse(s, QA_START, "lunch", { orderId: id }));
      expect(lunch(next)).toMatchObject({ fastFoodOrderId: id, eaten: true });
      inBand(next, QA_START, `ate ${id}`);
      // On this phone, and on another one that only knows the plan.
      for (const phone of [next, { ...next, offPlan: undefined }]) {
        const back = undoOffPlan(phone, QA_START, "lunch");
        expect(lunch(back).fastFoodOrderId).toBeUndefined();
        expect(lunch(back).eaten).toBe(false);
        expect(lunch(back).mealId).not.toBe(slow.id);
        expect(quickLunches).toContain(lunch(back).mealId);
        inBand(back, QA_START, `undid ${id}`);
      }
      // Asking again changes nothing.
      expect(swapOutSlow(next, QA_START)).toBe(next);
    }
  });
  it("undoing without quick meals still gives the planned meal back", () => {
    const { s, slow } = withSlowLunch();
    expect(lunch(undoOffPlan(ateSomethingElse(s, QA_START, "lunch", { orderId: ESTIMATES[1].id }), QA_START, "lunch")).mealId).toBe(slow.id);
    expect(getMeal(slow.id).prepMinutes).toBeGreaterThanOrEqual(40);
  });
  it("leaves days alone that already fit", () => {
    const s = ateSomethingElse(made(PEOPLE[0]), QA_START, "lunch", { orderId: ESTIMATES[1].id });
    expect(settlePlan(s, QA_START)).toBe(s);
  });
});

describe("eating together", () => {
  const all = (s: AppState, label: string) => { for (const day of s.plan) inBand(s, day.date, label); };
  it("the cook's days fit whatever the others avoid, for 8 start dates", () => {
    for (let n = 0; n < 8; n++) {
      const start = addDays(QA_START, n);
      for (const who of PEOPLE) {
        for (const avoid of [["dairy"], ["gluten", "eggs"], ["beef", "pork", "spicy"]]) {
          all(fitHousehold({ ...made(who, start), household: { people: [{ ...newPerson("a"), avoid }, { ...newPerson("b"), vegetarian: true }] } }, start), `${who.name}, others avoid ${avoid.join()}`);
        }
      }
    }
  });
  it("everybody's days fit with somebody else's dinners, and after leaving", () => {
    for (let n = 0; n < 8; n++) {
      const start = addDays(QA_START, n);
      for (const cook of PEOPLE) {
        const dinners = made(cook, addDays(start, -3)).plan.map((d) => ({ date: d.date, mealId: d.meals.find((m) => m.slot === "dinner")!.mealId }));
        for (const who of PEOPLE) {
          const joined = adoptDinners(made(who, start), dinners, start);
          all(joined, `${who.name} eating with ${cook.name}`);
          all(releaseDinners(joined, start), `${who.name} after leaving ${cook.name}`);
        }
      }
    }
  });
});

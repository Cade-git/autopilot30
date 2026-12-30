import { describe, expect, it } from "vitest";
import { applyCycleAdaptation } from "@/lib/adaptation";
import { targetsOn } from "@/lib/checkin";
import { replaceMeal } from "@/lib/composePlan";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { groceryItems, ateSomethingElse, setEaten, swapGroups, undoOffPlan } from "@/lib/kitchen";
import { totalMinutes } from "@/lib/mealTime";
import { ESTIMATES } from "@/lib/offPlan";
import { getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { dayChecklist, streak, streakToCarry } from "@/lib/progress";
import { dayKcal } from "@/lib/rebalance";
import { emptyState } from "@/lib/state";
import { sundayPrepTips, weekMeals } from "@/lib/sundayPrep";
import type { AppState, MealSlot, Targets } from "@/lib/types";

const START = "2027-01-04";
type Quiz = Parameters<typeof applyLocalQuiz>[1];
const quiz = (over: Partial<Quiz> = {}): Quiz => ({
  units: "imperial", sex: "female", age: 34, heightCm: 165, startWeightKg: 82, goalWeightKg: 70, activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, ...over,
}) as Quiz;
function person(over: Partial<Quiz> = {}): AppState & { targets: Targets } {
  const made = applyLocalQuiz(emptyState(), quiz(over), START, false, "u");
  if (typeof made === "string" || !made.targets) throw new Error("no plan");
  return made as AppState & { targets: Targets };
}
const mealAt = (s: AppState, date: string, slot: MealSlot) => s.plan.find((d) => d.date === date)!.meals.find((m) => m.slot === slot)!;
const minutes = (id: string) => totalMinutes(getMeal(id));

describe("after I ate something else", () => {
  it.each([["everything", {}], ["vegetarian", { dietPreference: "vegetarian" }], ["a man", { sex: "male", heightCm: 183, startWeightKg: 100, goalWeightKg: 86 }]] as [string, Partial<Quiz>][])("never turns the evening into a long cook: %s", (_, over) => {
    const s = person(over);
    for (const day of s.plan.slice(0, 14)) for (const slot of ["breakfast", "lunch"] as const) for (const eat of ESTIMATES) {
      const next = ateSomethingElse(s, day.date, slot, { orderId: eat.id });
      const after = next.plan.find((d) => d.date === day.date)!;
      for (const m of after.meals) {
        const before = day.meals.find((x) => x.slot === m.slot)!;
        if (m.slot !== slot && m.mealId !== before.mealId) expect(minutes(m.mealId), `${day.date} ${getMeal(m.mealId).name}`).toBeLessThanOrEqual(minutes(before.mealId) + 15);
      }
      expect(Math.abs(dayKcal(after, targetsOn(s, day.date).calorieTarget) - targetsOn(s, day.date).calorieTarget)).toBeLessThanOrEqual(75);
    }
  });

  it("keeps the dishes when other sizes do it", () => {
    const s = person();
    const traded = s.plan.slice(0, 14).filter((day) => {
      const after = ateSomethingElse(s, day.date, "breakfast", { orderId: ESTIMATES[1].id }).plan.find((d) => d.date === day.date)!;
      return after.meals.some((m, i) => m.slot !== "breakfast" && m.mealId !== day.meals[i].mealId);
    });
    expect(traded.length).toBeLessThanOrEqual(3);
  });

  it("only writes it down on a day that is over", () => {
    const s = person();
    const next = ateSomethingElse(s, START, "breakfast", { orderId: ESTIMATES[2].id }, { today: addDays(START, 3) });
    for (const slot of ["lunch", "dinner", "snack"] as const) expect(mealAt(next, START, slot).mealId).toBe(mealAt(s, START, slot).mealId);
    expect(mealAt(next, START, "breakfast")).toMatchObject({ eaten: true, fastFoodOrderId: ESTIMATES[2].id });
  });

  it("undo doesn't rewrite a meal they ate since", () => {
    const s = person({ startWeightKg: 62, goalWeightKg: 54, heightCm: 155 });
    const found = s.plan.flatMap((day) => {
      const next = ateSomethingElse(s, day.date, "breakfast", { orderId: ESTIMATES[2].id });
      const changed = (["lunch", "dinner", "snack"] as const).find((slot) => mealAt(next, day.date, slot).mealId !== mealAt(s, day.date, slot).mealId);
      return changed ? [{ date: day.date, slot: changed, next }] : [];
    })[0];
    const ate = setEaten(found.next, found.date, found.slot, true);
    const back = undoOffPlan(ate, found.date, "breakfast");
    expect(mealAt(back, found.date, found.slot)).toMatchObject({ mealId: mealAt(ate, found.date, found.slot).mealId, eaten: true });
    expect(mealAt(back, found.date, "breakfast").mealId).toBe(mealAt(s, found.date, "breakfast").mealId);
  });
});

describe("swaps", () => {
  it("puts dishes that take much longer after the others", () => {
    const s = person();
    for (const day of s.plan.slice(0, 10)) for (const slot of ["lunch", "dinner"] as const) {
      const limit = minutes(mealAt(s, day.date, slot).mealId) + 15;
      const slow = swapGroups(s, day.date, slot, START).rest.map(({ meal }) => minutes(meal.id) > limit);
      expect(slow, `${day.date} ${slot}`).toEqual([...slow].sort((a, b) => Number(a) - Number(b)));
    }
  });

  it("replaces a deleted recipe with different meals through the month", () => {
    const s = person();
    const id = mealAt(s, START, "dinner").mealId;
    const everywhere = { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: id, originalMealId: id } : m)) })) };
    const dinners = replaceMeal(everywhere, id, START).plan.map((d) => d.meals.find((m) => m.slot === "dinner")!.mealId);
    expect(new Set(dinners).size).toBeGreaterThanOrEqual(8);
  });
});

describe("groceries", () => {
  it("asks only for what is still to be cooked, and keeps what was checked", () => {
    const s = person();
    const day6 = addDays(START, 5);
    const all = groceryItems(s, 0, START);
    const late = groceryItems(s, 0, day6);
    expect(late.length).toBeLessThan(all.length * 0.75);
    const ahead = new Set(s.plan.slice(5, 7).flatMap((d) => d.meals.map((m) => m.mealId)));
    for (const item of late) expect(item.mealIds.some((id) => ahead.has(id)), item.name).toBe(true);
    const gone = all.find((item) => !late.some((other) => other.key === item.key))!;
    expect(groceryItems({ ...s, groceryChecks: { [`0:${gone.key}`]: true } }, 0, day6).find((item) => item.key === gone.key)?.checked).toBe(true);
  });
});

describe("the streak", () => {
  const lived = (s: AppState): AppState => ({
    ...s,
    plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) })),
    logs: Object.fromEntries(s.plan.map((d) => [d.date, { date: d.date, stepsDone: true, waterOz: 0 }])) as unknown as AppState["logs"],
  });

  it("needs meals and steps, not the scale", () => {
    const s = lived(person());
    expect(dayChecklist(s.plan[0], s.logs[START])).toMatchObject({ complete: true, weighInDone: false, doneCount: 2 });
  });

  it("goes on in the next 30 days, and starts again after a missed day", () => {
    const s = lived(person());
    const day31 = addDays(START, 30);
    const next = applyCycleAdaptation(s, day31)!;
    expect(streak(next.plan, next.logs, day31, next.settings.streak)).toBe(30);
    const done = { ...next, plan: next.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) })), logs: { ...next.logs, [day31]: { date: day31, stepsDone: true } as AppState["logs"][string] } };
    expect(streak(done.plan, done.logs, addDays(day31, 1), done.settings.streak)).toBe(31);
    // Day 31 was left open, so on day 33 there is nothing to carry.
    expect(streak(next.plan, next.logs, addDays(day31, 2), next.settings.streak)).toBe(0);
    // They came back a week later: the days between broke it.
    const late = applyCycleAdaptation(s, addDays(day31, 7))!;
    expect(streak(late.plan, late.logs, addDays(day31, 7), late.settings.streak)).toBe(0);
  });

  it("carries nothing when the last day was missed", () => {
    const s = lived(person());
    expect(streakToCarry({ ...s, logs: { ...s.logs, [addDays(START, 29)]: { ...s.logs[START], stepsDone: false } } })).toBeUndefined();
  });
});

describe("plates and tips", () => {
  it("keeps somebody who gains weight near the protein range", () => {
    const s = person({ sex: "male", heightCm: 178, startWeightKg: 68, goalWeightKg: 75 });
    const grams = s.plan.reduce((sum, day) => {
      const portions = dayPortions(day, s.targets.calorieTarget, s.targets.proteinFloorG);
      return sum + day.meals.reduce((g, m) => g + getMeal(m.mealId).proteinG * portions[m.slot].portion, 0);
    }, 0) / s.plan.length;
    expect(grams).toBeGreaterThanOrEqual(s.targets.proteinFloorG);
    expect(grams / (68 * 2.20462)).toBeLessThanOrEqual(1.3);
  });

  it("names the first days' meals and nothing the week doesn't hold", () => {
    const s = person();
    for (let week = 0; week < 4; week++) {
      const tips = sundayPrepTips(s.plan, week).join(" ");
      expect(tips).not.toMatch(/tofu|pouch|week's chicken once/);
      const named = weekMeals(s.plan, week).filter((meal) => tips.includes(meal.name));
      const early = new Set(s.plan.slice(week * 7, week * 7 + 3).flatMap((d) => d.meals.map((m) => m.mealId)));
      for (const meal of named) expect(early.has(meal.id), meal.name).toBe(true);
    }
  });
});

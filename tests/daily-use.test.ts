import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({ useApp: () => ({ state: null, today: "2027-01-06" }) }));

import { eatingOutSlot } from "@/components/meals/EatingOutRescue";
import { forMealTime } from "@/components/meals/OrderFinder";
import { DailyChecklist, checklistRows, paceLine } from "@/components/today/DailyChecklist";
import { MealCard } from "@/components/today/MealCard";
import { isFarOff, WeighInCard } from "@/components/today/WeighInCard";
import { addDays } from "@/lib/dates";
import { dayDone } from "@/lib/dayDone";
import { rankEatingOutOrders } from "@/lib/eatingOut";
import { DEFAULT_PUSH_PREFERENCES, normalizePushPreferences, pushMessage, type PushDay } from "@/lib/logic/pushSchedule";
import { getMeal } from "@/lib/plan";
import { groceryWeekToOpen, nextShopWeek, weekFromParam } from "@/lib/planView";
import { dayPortions } from "@/lib/portions";
import { dayChecklist } from "@/lib/progress";
import { changesSince, fromEntries, markSent, merge, toEntries } from "@/lib/sync";
import type { AppState, MealSlot } from "@/lib/types";
import { person, START } from "./foodState";

/** Everything done on one day. */
const finish = (s: AppState, dayNumber: number): AppState => {
  const { date } = s.plan[dayNumber - 1];
  return {
    ...s,
    plan: s.plan.map((d) => (d.date === date ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) } : d)),
    logs: { ...s.logs, [date]: { date, stepsDone: true } },
  };
};

describe("a finished day", () => {
  const start = person();
  const cooks = start.plan.find((d) => d.meals.some((m) => m.batchRole === "cook"))!;

  it("says what tomorrow starts with, or that lunch is made", () => {
    const plain = start.plan.find((d) => d.dayNumber < 30 && d.meals.every((m) => m.batchRole !== "cook"))!;
    const s = finish(start, plain.dayNumber);
    expect(dayDone(s, s.plan[plain.dayNumber - 1], plain.date)).toEqual({
      title: `Day ${plain.dayNumber} complete. EasyLean on.`, complete: true,
      next: `Tomorrow starts with ${getMeal(s.plan[plain.dayNumber].meals[0].mealId).name}.`,
    });
    const cooked = finish(start, cooks.dayNumber);
    expect(dayDone(cooked, cooked.plan[cooks.dayNumber - 1], cooks.date)?.next).toBe("Tomorrow's lunch is already made.");
  });
  it("keeps quiet about tomorrow on a day that is over, and says nothing on an open one", () => {
    const s = finish(start, 1);
    expect(dayDone(s, s.plan[0], addDays(START, 3))).toEqual({ title: "Day 1 complete. EasyLean on.", complete: true });
    expect(dayDone(start, start.plan[0], START)).toBeNull();
  });
  it("marks day 30", () => {
    const { date } = start.plan[29];
    expect(dayDone(start, start.plan[29], date)).toEqual({ title: "Last day of your 30.", complete: false });
    const s = finish(start, 30);
    expect(dayDone(s, s.plan[29], date)).toEqual({ title: "30 days, planned and done.", next: "Month 2 is ready tomorrow.", complete: true });
    expect(dayDone({ ...s, cycleNumber: 2 }, s.plan[29], date)?.next).toBe("Month 3 is ready tomorrow.");
  });
  it("needs meals and steps, and takes the weigh-in as a bonus", () => {
    const s = finish(start, 1);
    expect(dayChecklist(s.plan[0], s.logs[START])).toMatchObject({ complete: true, weighInDone: false, doneCount: 2 });
    const rows = checklistRows(dayChecklist(s.plan[0], undefined), undefined, s.targets!, "imperial");
    const html = renderToStaticMarkup(createElement(DailyChecklist, { rows, footer: paceLine(dayChecklist(s.plan[0], undefined), {}, START, "imperial") }));
    expect(html).toContain("When you like");
    expect(html).toContain("Weigh in to start a 7-day trend.");
    expect(html).not.toMatch(/of 3|\/3/);
  });
});

describe("the meal card", () => {
  const s = person();
  const planned = s.plan[0].meals[0];
  const card = (onSwap?: () => void) => renderToStaticMarkup(createElement(MealCard, {
    planned, size: dayPortions(s.plan[0], s.targets!.calorieTarget, s.targets!.proteinFloorG)[planned.slot], eater: { dislikes: [], diet: "everything" },
    onSwap, onToggleEaten: () => {}, onSomethingElse: () => {}, onUsePlanned: () => {},
  }));
  it("offers a swap only while the day is still open", () => {
    expect(card(() => {})).toContain("Swap Meal");
    expect(card()).not.toContain("Swap Meal");
    expect(card()).toContain("I ate something else");
  });
});

describe("grocery weeks", () => {
  it("turns to the next week in the last two days", () => {
    expect([1, 5, 6, 7, 8, 13, 27, 28, 29, 30].map(nextShopWeek)).toEqual([null, null, 1, 1, null, 2, 4, 4, null, null]);
    expect(groceryWeekToOpen(6, 20)).toBe(0);
    expect(groceryWeekToOpen(6, 2)).toBe(1);
    expect(groceryWeekToOpen(4, 0)).toBe(0);
    expect(groceryWeekToOpen(30, 0)).toBe(4);
  });
  it("reads the week of a link, and only a real one", () => {
    expect(["1", "5", "0", "6", "x", "", null].map(weekFromParam)).toEqual([0, 4, null, null, null, null, null]);
  });
});

describe("eating out", () => {
  const meals = (eaten: MealSlot[]) => (["breakfast", "lunch", "dinner", "snack"] as const).map((slot) => ({ slot, eaten: eaten.includes(slot) }));
  it("starts with the next meal, and with dinner once breakfast is behind them", () => {
    expect(eatingOutSlot(meals([]), 8)).toBe("breakfast");
    expect(eatingOutSlot(meals([]), 11)).toBe("dinner");
    expect(eatingOutSlot(meals(["breakfast"]), 9)).toBe("dinner");
    expect(eatingOutSlot(meals(["breakfast", "dinner"]), 9)).toBe("lunch");
    expect(eatingOutSlot(meals(["breakfast", "lunch", "dinner", "snack"]), 20)).toBe("snack");
  });
  it("puts breakfast orders first at breakfast and last at dinner, but never over one that fits", () => {
    const ranked = rankEatingOutOrders("everything", [], { remainingCalories: 500, remainingProteinG: 40 });
    const morning = forMealTime(ranked, "breakfast");
    expect(morning[0].order.breakfastOnly).toBe(true);
    expect(forMealTime(ranked, "dinner")[0].order.breakfastOnly).toBeFalsy();
    const fits = morning.map((r) => r.fitsBudget);
    expect(fits).toEqual([...fits].sort((a, b) => Number(b) - Number(a)));
  });
});

describe("weigh-ins", () => {
  it("asks about a number that is far from the last one", () => {
    expect(isFarOff(63.5, 81.6)).toBe(true);
    expect(isFarOff(85, 81.6)).toBe(false);
    expect(isFarOff(63.5, undefined)).toBe(false);
  });
  it("offers Remove only for a saved one", () => {
    const card = (weightKg?: number) => renderToStaticMarkup(createElement(WeighInCard, { weightKg, units: "imperial", onSave: () => {}, onRemove: () => {} }));
    expect(card(80)).toContain(">Remove<");
    expect(card()).not.toContain(">Remove<");
  });
  it("stays removed after a sync, also while the first save is still under way", () => {
    const key = `log:${START}:weightKg`;
    const base = person();
    const before = toEntries(base);
    const weighed: AppState = { ...base, logs: { [START]: { date: START, stepsDone: false, weightKg: 63.5 } } };
    const removed: AppState = { ...base, logs: { [START]: { date: START, stepsDone: false, weightKg: undefined } } };
    const sent = toEntries(weighed);
    const changes = changesSince(before, sent);
    expect(changes).toEqual({ [key]: 63.5 });
    // The answer to the save comes back after Remove was tapped.
    const late = merge({ [key]: 63.5 }, markSent(before, changes), sent, toEntries(removed), changes);
    expect(late.now[key]).toBeUndefined();
    const undo = changesSince(late.saved, late.now);
    expect(undo).toEqual({ [key]: null });
    const after = merge({ [key]: null }, markSent(late.saved, undo), late.now, late.now, undo);
    expect(changesSince(after.saved, after.now)).toEqual({});
    expect(fromEntries(after.now, base).logs[START]?.weightKg).toBeUndefined();
  });
});

describe("the words of a reminder", () => {
  const day = (over: Partial<PushDay> = {}): PushDay => ({
    dayNumber: 3, complete: false,
    meals: [{ slot: "lunch", eaten: true, name: "Tuna Salad", minutes: 10 }, { slot: "dinner", eaten: false, name: "Turkey Chili", minutes: 25 }], ...over,
  });
  it("says the meal and how long it takes", () => {
    expect(pushMessage("dinner", day())?.body).toBe("Dinner is Turkey Chili. 25 minutes to make.");
    expect(pushMessage("dinner", day({ meals: [{ slot: "dinner", eaten: false, name: "Pot Roast" }] }))?.body).toBe("Dinner is Pot Roast.");
    expect(pushMessage("dinner", day({ meals: [{ slot: "dinner", eaten: false }] }))?.body).toBe("Your planned dinner is waiting on Today.");
    expect(pushMessage("morning_summary", day())?.body).toBe("Today: Tuna Salad and Turkey Chili.");
  });
  it("has nothing to say about what is done or not planned", () => {
    expect(pushMessage("lunch", day())).toBeNull();
    expect(pushMessage("breakfast", day())).toBeNull();
    expect(pushMessage("evening_nudge", day({ complete: true }))).toBeNull();
    expect(pushMessage("evening_nudge", day())).not.toBeNull();
    expect(pushMessage("breakfast", null)?.body).toBe("Your planned breakfast is ready when you are.");
  });
  it("links the grocery reminder to the week it is about", () => {
    expect(pushMessage("weekly_grocery", day({ dayNumber: 6 }))).toMatchObject({ body: "Your list for days 8 to 14 is ready to shop.", url: "/groceries?week=2" });
    expect(pushMessage("weekly_grocery", day())).toMatchObject({ url: "/groceries" });
  });
  it("leaves the afternoon check-in off until somebody wants it, and keeps a saved choice", () => {
    expect(DEFAULT_PUSH_PREFERENCES.afternoonCheckin).toBe(false);
    expect(normalizePushPreferences({ afternoon_checkin: true }).afternoonCheckin).toBe(true);
  });
});

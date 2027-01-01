import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BatchPill } from "@/components/meals/BatchPill";
import { pairSplit } from "@/lib/batch";
import { addDays } from "@/lib/dates";
import { FAST_FOOD } from "@/lib/data/library";
import { dayDone } from "@/lib/dayDone";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { buildGroceryList, checkKey, foodsAhead, isMoreKey, WEEK_COUNT } from "@/lib/groceries";
import { addToThisWeek, ateSomethingElse, clearGroceries, doneShopping, groceryItems, planEatingOut, planNewRecipe, putMeal, restoreDay, setEaten, swapGroups, toggleGroceryItem, undoOffPlan } from "@/lib/kitchen";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { isStockItem } from "@/lib/logic/inventory";
import { isStapleName } from "@/lib/logic/storeFoods";
import { getMeal, setCustomMeals } from "@/lib/plan";
import { swapOutSlow } from "@/lib/quickPlan";
import { smartReminder } from "@/lib/smartReminder";
import { emptyState } from "@/lib/state";
import { keepLivedDays } from "@/lib/livedPlan";
import { isAppState } from "@/lib/storage/validate";
import { readSaved } from "@/lib/storage/localStorageAdapter";
import { fromEntries, merge, toEntries } from "@/lib/sync";
import type { AppState, UserProfile } from "@/lib/types";
import { person, START } from "./foodState";

/**
 * Two food bugs. The "Refrigerate within 2 hours" note went away with a sync, while the saved plate was in the fridge.
 * And a "More to buy" row on a later week stayed on the list however often it was tapped, buying more food every time.
 */

const at = (n: number) => addDays(START, n - 1);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const mealName = (id: string) => getMeal(id).name;
const cookDay = (s: AppState) => s.plan.find((d) => d.meals.some((m) => m.batchRole === "cook"))!;
const dinnerOf = (s: AppState, day: number) => s.plan[day - 1].meals.find((m) => m.slot === "dinner")!;
const lunchOf = (s: AppState, day: number) => s.plan[day - 1].meals.find((m) => m.slot === "lunch")!;

describe("the notes on a saved plate", () => {
  const s = person();
  const day = cookDay(s).dayNumber;
  const date = at(day);
  const ate = setEaten(s, date, "dinner", true);
  /** The same account after the server answered. */
  const synced = (state: AppState, device = state) => fromEntries(clone(toEntries(state)), device);
  const notes = (state: AppState) => {
    expect(dinnerOf(state, day)).toMatchObject({ eaten: true, batchRole: "cook", batchCount: 2 });
    expect(lunchOf(state, day + 1)).toMatchObject({ batchRole: "leftover", batchFromDay: day });
    expect(renderToStaticMarkup(createElement(BatchPill, { role: dinnerOf(state, day).batchRole }))).toContain("Refrigerate the extra portion within 2 hours of cooking.");
    expect(renderToStaticMarkup(createElement(BatchPill, { role: lunchOf(state, day + 1).batchRole }))).toContain("reheat until steaming hot (165°F)");
  };

  it("stay after dinner is eaten and a weigh-in is saved", () => {
    const weighed = { ...ate, logs: { ...ate.logs, [date]: { ...(ate.logs[date] ?? { date, stepsDone: false }), weightKg: 80.123456 } } };
    const sent = toEntries(weighed);
    // The server rounds the weight, so its answer differs and is taken in.
    const answer = { ...clone(sent), [`log:${date}:weightKg`]: 80.12 };
    const merged = merge(answer, toEntries(s), sent, sent, { [`log:${date}:weightKg`]: 80.123456 });
    const next = fromEntries(merged.now, weighed);
    expect(next.logs[date].weightKg).toBe(80.12);
    notes(next);
    notes(synced(next));
  });
  it("stay on another phone, after a reload, and for the reminder the server sends", () => {
    notes(synced(ate, { ...emptyState(), access: "paid" }));
    notes(readSaved(JSON.stringify(ate))!.state);
  });
  it("keep the line about tomorrow's lunch once the day is done", () => {
    let full = ate;
    for (const m of s.plan[day - 1].meals) full = setEaten(full, date, m.slot, true);
    const done = { ...full, logs: { ...full.logs, [date]: { date, stepsDone: true } } } as AppState;
    const line = (state: AppState) => dayDone(state, state.plan[day - 1], date)?.next;
    expect(line(done)).toBe("Tomorrow's lunch is already made.");
    expect(line(synced(done))).toBe("Tomorrow's lunch is already made.");
  });
  it("stay on tonight's dinner when tomorrow's lunch is swapped or eaten out, for the plate is in the fridge", () => {
    const options = swapGroups(ate, at(day + 1), "lunch", date);
    const other = [...options.have, ...options.one, ...options.rest][0].meal.id;
    for (const changed of [putMeal(ate, at(day + 1), "lunch", other), planEatingOut(ate, at(day + 1), "lunch", FAST_FOOD[0].id)]) {
      for (const state of [changed, synced(changed), readSaved(JSON.stringify(changed))!.state]) {
        expect(dinnerOf(state, day)).toMatchObject({ eaten: true, batchRole: "cook", batchCount: 2 });
        expect(renderToStaticMarkup(createElement(BatchPill, { role: dinnerOf(state, day).batchRole }))).toContain("Refrigerate the extra portion within 2 hours of cooking.");
        expect(lunchOf(state, day + 1).batchRole).toBeUndefined();
        // The new lunch's portion isn't the saved plate's.
        expect(pairSplit(state.plan, state.plan[day - 1], "dinner", () => state.targets!, 1200)).toBeUndefined();
      }
    }
  });
  it("end when the dinner itself is swapped or taken back, or the lunch was swapped before cooking", () => {
    const lunch = putMeal(ate, at(day + 1), "lunch", otherLunch(s));
    expect(dinnerOf(setEaten(lunch, date, "dinner", false), day).batchRole).toBeUndefined();
    const before = setEaten(putMeal(s, at(day + 1), "lunch", otherLunch(s)), date, "dinner", true);
    expect(dinnerOf(before, day).batchRole).toBeUndefined();
    const options = swapGroups(ate, date, "dinner", date);
    const dinner = [...options.have, ...options.one, ...options.rest].find((o) => o.meal.id !== dinnerOf(ate, day).mealId)!.meal.id;
    const swapped = putMeal(ate, date, "dinner", dinner);
    expect(dinnerOf(swapped, day).batchRole).toBeUndefined();
    expect(lunchOf(swapped, day + 1).batchRole).toBeUndefined();
  });
  it("aren't put on a dinner that was cooked for one", () => {
    // Tomorrow's lunch was swapped before cooking, and the swap taken back after. This device knows there is one plate.
    const lunchDay = s.plan[day];
    const swapped = setEaten(putMeal(s, at(day + 1), "lunch", otherLunch(s)), date, "dinner", true);
    const back = restoreDay(swapped, lunchDay, s.stock);
    expect(lunchOf(back, day + 1).mealId).toBe(dinnerOf(back, day).mealId);
    for (const state of [back, synced(back), readSaved(JSON.stringify(synced(back)))!.state]) {
      expect(dinnerOf(state, day).batchRole).toBeUndefined();
      expect(lunchOf(state, day + 1).batchRole).toBeUndefined();
    }
    // And any other eaten dinner gets no mark.
    const roles = (state: AppState) => state.plan.map((d) => d.meals.map((m) => m.batchRole));
    let all = s;
    for (const d of s.plan.slice(0, 10)) all = setEaten(all, d.date, "dinner", true);
    expect(roles(synced(all, { ...emptyState(), access: "paid" }))).toEqual(roles(s));
    expect(synced(all)).toMatchObject({ plan: all.plan, cooked: all.cooked });
    // Taking the tick off again leaves nothing behind on the plan.
    expect(s.plan.reduce((state, d) => setEaten(state, d.date, "dinner", false), all).plan).toEqual(s.plan);
  });
  it("come back on a phone that lost them to the old bug, with the next sync", () => {
    const lost = { ...ate, cooked: undefined, plan: ate.plan.map((d) => ({ ...d, meals: d.meals.map(({ batchRole: _r, batchCount: _c, batchFromDay: _f, ...m }) => m) })) };
    notes(synced(lost));
  });
  it("come back when a change to that lunch is taken back", () => {
    const lunchDate = at(day + 1);
    const dish = lunchOf(ate, day + 1).mealId;
    const order = FAST_FOOD[0].id;
    const swapped = putMeal(ate, lunchDate, "lunch", otherLunch(ate));
    expect(lunchOf(swapped, day + 1).batchRole).toBeUndefined();
    const ways: Record<string, AppState> = {
      undo: restoreDay(swapped, ate.plan[day], ate.stock),
      "undo after a sync": restoreDay(synced(swapped), ate.plan[day], ate.stock),
      "the same dish picked again": putMeal(swapped, lunchDate, "lunch", dish),
      "eating out, then not": planEatingOut(planEatingOut(ate, lunchDate, "lunch", order), lunchDate, "lunch", undefined),
      "ate something else, then undo": undoOffPlan(ateSomethingElse(ate, lunchDate, "lunch", { orderId: order }), lunchDate, "lunch"),
    };
    for (const [way, state] of Object.entries(ways)) {
      expect(lunchOf(state, day + 1).batchRole, way).toBe("leftover");
      notes(state);
      notes(synced(state));
      notes(synced(state, { ...emptyState(), access: "paid" }));
    }
  });

  const otherLunch = (state: AppState) => {
    const options = swapGroups(state, at(day + 1), "lunch", date);
    return [...options.have, ...options.one, ...options.rest].find((o) => o.meal.id !== dinnerOf(state, day).mealId)!.meal.id;
  };
});

describe("a lunch that is cooked already", () => {
  afterEach(() => setCustomMeals([]));
  const s = person();
  const pairs = s.plan.filter((d) => d.meals.some((m) => m.batchRole === "cook")).map((d) => d.dayNumber);
  const eatenOn = (day: number) => setEaten(s, at(day), "dinner", true);
  const kept = (state: AppState, day: number, why: string) => {
    expect(lunchOf(state, day + 1), `day ${day}, ${why}`).toMatchObject({ mealId: dinnerOf(s, day).mealId, batchRole: "leftover" });
    expect(dinnerOf(state, day), `day ${day}, ${why}`).toMatchObject({ eaten: true, batchRole: "cook" });
  };

  it("stays when the plan is made again, that evening or the next morning", () => {
    expect(pairs.length).toBeGreaterThan(8);
    const settings: [string, Partial<UserProfile>, Parameters<typeof rebuildUpcomingPlan>[3]][] = [
      ["new likes", {}, { foodLikes: ["shrimp", "salmon"] }],
      ["quick meals", { quickMeals: true }, undefined],
      ["goal weight", { goalWeightKg: s.profile!.goalWeightKg + 5 }, undefined],
      ["a dislike", {}, { foodDislikes: ["tuna"] }],
    ];
    for (const day of pairs.filter((_, i) => i % 3 === 0)) for (const today of [at(day), at(day + 1)]) for (const [why, change, prefs] of settings) {
      const ate = eatenOn(day);
      const made = rebuildUpcomingPlan(ate, today, { ...ate.profile!, ...change }, prefs);
      if (typeof made === "string") throw new Error(made);
      const next = change.quickMeals ? swapOutSlow(made, today) : made;
      if (prefs?.foodDislikes && /tuna/i.test(JSON.stringify(dinnerOf(s, day)))) continue;
      kept(next, day, `${why}, ${today === at(day) ? "that evening" : "next morning"}`);
      const lunchDay = next.plan[day];
      expect(new Set(lunchDay.meals.map((m) => m.mealId)).size).toBe(lunchDay.meals.length);
    }
  });
  it("stays when the new plan has the same dish later that day", () => {
    for (const day of pairs) {
      const ate = eatenOn(day);
      const dish = dinnerOf(ate, day).mealId;
      const rebuilt = s.plan.map((d) => ({ ...d, meals: d.meals.map(({ batchRole: _r, batchCount: _c, batchFromDay: _f, ...m }) =>
        d.dayNumber !== day + 1 ? m : m.slot === "lunch" ? { ...m, mealId: "el001", originalMealId: "el001" } : m.slot === "dinner" ? { ...m, mealId: dish, originalMealId: dish } : m) }));
      const next = { ...ate, plan: keepLivedDays(ate.plan, rebuilt, at(day), { diet: "everything" }, ate.cooked) };
      kept(next, day, "same dish at dinner");
      expect(dinnerOf(next, day + 1).mealId).toBe(dinnerOf(s, day + 1).mealId);
    }
  });
  it("isn't replaced by a new recipe, and leaves no wrong notes in later weeks", () => {
    const mine = normalizeCustomRecipes([{
      id: "cr-lunch-0001", title: "Mine", slot: "lunch", servings: 2, prepMinutes: 20, calories: 500, proteinG: 35, carbs: 40, fat: 18, fiber: 5, source: "manual", portionMultiplier: 1,
      ingredients: [{ name: "Halibut fillet", qty: 2, unit: "count", aisle: "pantry_frozen" }], steps: ["Cook."], createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
    }])[0];
    setCustomMeals([mine]);
    for (const day of pairs) {
      const ate: AppState = { ...eatenOn(day), customRecipes: [mine], recipePlanMode: "mix" };
      const added = addToThisWeek(ate, mine.id, at(day));
      if (added && "state" in added) kept(added.state, day, "add to this week");
      const planned = planNewRecipe(ate, mine.id, at(day));
      if (!planned) continue;
      kept(planned.state, day, "a saved recipe");
      expect(planned.state.plan).toEqual(readSaved(JSON.stringify(planned.state))!.state.plan);
    }
  });
  it("moves a recipe of their own to another day when the saved plate takes its place in a rebuild", () => {
    const mine = normalizeCustomRecipes([{
      id: "cr-lunch-0002", title: "Mine", slot: "lunch", servings: 2, prepMinutes: 20, calories: 500, proteinG: 35, carbs: 40, fat: 18, fiber: 5, source: "manual", portionMultiplier: 1,
      ingredients: [{ name: "Halibut fillet", qty: 2, unit: "count", aisle: "pantry_frozen" }], steps: ["Cook."], createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
    }])[0];
    setCustomMeals([mine]);
    for (const day of pairs.filter((n) => n % 7 && n % 7 !== 6)) {
      const ate: AppState = { ...eatenOn(day), customRecipes: [mine], recipePlanMode: "mix" };
      const next = rebuildUpcomingPlan(ate, at(day), ate.profile!) as AppState;
      expect(lunchOf(next, day + 1).batchRole, `day ${day}`).toBe("leftover");
      const week = Math.floor((day - 1) / 7);
      expect(next.plan.slice(week * 7, week * 7 + 7).some((d) => d.meals.some((m) => m.mealId === mine.id)), `day ${day}`).toBe(true);
    }
  });
  it("needs no meat from the freezer", () => {
    let seen = 0;
    for (const day of pairs) {
      let state = s;
      for (const week of [0, 1, 2, 3, 4]) for (const row of groceryItems(state, week, START)) if (!row.checked) state = toggleGroceryItem(state, week, row.key, START);
      state = { ...state, stock: Object.fromEntries(Object.entries(state.stock!).map(([key, item]) => [key, item.aisle === "meat_deli" ? { ...item, frozenOn: START } : item])) };
      const reminder = smartReminder(setEaten(state, at(day), "dinner", true), at(day));
      if (reminder?.title !== "Thaw it for tomorrow") continue;
      seen += 1;
      const lunch = lunchOf(state, day + 1).mealId;
      expect(state.plan[day].meals.filter((m) => m.mealId !== lunch).length).toBeGreaterThan(0);
      expect(reminder.body).not.toContain(`tomorrow's ${mealName(lunch)}.`);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("ticking food off on any week", () => {
  const styles = ["everything", "chicken_lover", "vegetarian"] as const;
  const bought = (s: AppState, key: string) => s.stock?.[key]?.qty ?? 0;
  const more = (s: AppState, week: number, today: string) => groceryItems(s, week, today).filter((i) => isMoreKey(i.key));

  it("ticks the row that was tapped, on every week, whatever was bought before", () => {
    // Every tap is looked at once in full; the other styles are looked at week by week.
    for (const [style, today, first] of [["everything", at(6), true], ["chicken_lover", START, false], ["vegetarian", at(6), false]] as const) {
      let s = person({ style });
      if (first) for (const item of groceryItems(s, 0, START)) s = toggleGroceryItem(s, 0, item.key, START);
      for (let week = 0; week < WEEK_COUNT; week++) {
        const rows = groceryItems(s, week, today).filter((i) => !i.checked);
        for (const row of rows) {
          s = toggleGroceryItem(s, week, row.key, today);
          if (style === "everything" && row.aisle !== "pantry_frozen") expect(more(s, week, today).map((i) => i.name), `${style} ${today} week ${week} ${row.name}`).toEqual([]);
        }
        const after = groceryItems(s, week, today);
        expect(after.every((i) => i.checked), `week ${week}`).toBe(true);
        expect(new Set(after.map((i) => i.key)).size).toBe(after.length);
        // Shopping for this week asks no other week that is ticked for more.
        for (let other = 0; other < week; other++) expect(more(s, other, today)).toEqual([]);
      }
      expect(isAppState(s)).toBe(true);
    }
  });
  it("doesn't let an earlier week use up what was bought for a later one", () => {
    const s = person();
    const need = (week: number) => new Map(buildGroceryList(s.plan, week, {}, () => s.targets!.calorieTarget).map((i) => [i.key, i.covers!]));
    const [first, last] = [need(0), need(4)];
    let next = s;
    for (const row of groceryItems(s, 4, START)) next = toggleGroceryItem(next, 4, row.key, START);
    const left = new Map(groceryItems(next, 0, START).map((i) => [i.key, i]));
    let both = 0;
    for (const item of groceryItems(s, 0, START)) {
      const still = left.get(item.key);
      if (!last.has(item.key)) expect(still, item.name).toEqual(item);
      // Only the rest of a package may shorten the list, never the week 5 food itself.
      else if (!isStapleName(item.name)) {
        both += 1;
        expect(bought(next, item.key) + (still?.food.qty ?? 0), item.name).toBeGreaterThanOrEqual(0.5 * (first.get(item.key)! + last.get(item.key)!));
        expect(still?.checked ?? false).toBe(false);
      }
    }
    expect(both).toBeGreaterThan(0);
  });
  it("buys a More to buy row once, with one tap, and takes everything back with the line", () => {
    let seen = 0;
    for (const style of styles) for (const week of [0, 1]) {
      let s = person({ style });
      for (const item of groceryItems(s, week, START)) s = toggleGroceryItem(s, week, item.key, START);
      for (const day of s.plan.slice(week * 7, week * 7 + 7)) {
        for (const choice of swapGroups(s, day.date, "dinner", START).rest.slice(0, 1)) {
          const swapped = putMeal(s, day.date, "dinner", choice.meal.id);
          for (const row of more(swapped, week, START)) {
            seen += 1;
            const once = toggleGroceryItem(swapped, week, row.key, START);
            expect(more(once, week, START).map((i) => i.key), row.name).not.toContain(row.key);
            expect(bought(once, row.food.key)).toBeCloseTo(bought(swapped, row.food.key) + row.food.qty, 0);
            expect(isStockItem(once.stock![row.food.key])).toBe(true);
            // Tapped again it isn't on the list anymore, so nothing is bought twice.
            const line = groceryItems(once, week, START).find((i) => i.key === row.food.key)!;
            expect(line.checked).toBe(true);
            expect(bought(toggleGroceryItem(once, week, line.key, START), row.food.key), row.name).toBeCloseTo(0, 0);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(5);
  });
  it("still asks only for what a swap is short of, and nothing when enough is at home", () => {
    let s = person();
    const item = groceryItems(s, 0, START).find((i) => i.food.unit === "g" && i.mealIds.length === 1 && !isStapleName(i.name) && i.aisle === "meat_deli")!;
    s = toggleGroceryItem(s, 0, item.key, START);
    const line = s.stock![item.food.key];
    expect(line.lists).toEqual({ 0: { covers: expect.any(Number), bought: Math.round(item.food.qty * 100) / 100 } });
    expect(more({ ...s, stock: { ...s.stock, [item.food.key]: { ...line, qty: 0 } } }, 0, START)).toEqual([]);
  });
  it("gives every purchase of a week back when it is unchecked, and no other week's", () => {
    let s = person();
    for (const row of groceryItems(s, 0, START)) s = toggleGroceryItem(s, 0, row.key, START);
    const one = clone(s.stock!);
    for (const row of groceryItems(s, 1, START)) s = toggleGroceryItem(s, 1, row.key, START);
    const options = swapGroups(s, at(9), "dinner", START);
    s = putMeal(s, at(9), "dinner", [...options.rest, ...options.one, ...options.have][0].meal.id);
    for (const row of groceryItems(s, 1, START).filter((i) => !i.checked)) s = toggleGroceryItem(s, 1, row.key, START);
    const back = clearGroceries(s, 1, START);
    for (const key of Object.keys(back.stock!)) expect(bought(back, key), key).toBeCloseTo(one[key]?.qty ?? 0, 0);
    expect(Object.keys(back.groceryChecks).some((key) => key.startsWith("1:"))).toBe(false);
    expect(groceryItems(back, 0, START).every((i) => i.checked)).toBe(true);
  });
  /** Foods the ticked weeks' meals still need, well short at home, with no row anywhere asking for more. */
  const silent = (s: AppState, today: string) => {
    const week = (n: number) => groceryItems(s, n, today);
    const ticked = [0, 1, 2, 3, 4].filter((n) => Object.keys(s.groceryChecks).some((key) => s.groceryChecks[key] && key.startsWith(`${n}:`)));
    const asks = new Set(ticked.flatMap((n) => week(n).filter((i) => !i.checked).map((i) => i.food.key)));
    const kcal = () => ({ calorieTarget: s.targets!.calorieTarget, proteinFloorG: s.targets!.proteinFloorG });
    const need = new Map<string, number>();
    for (const n of ticked) for (const [key, qty] of foodsAhead(s.plan, today, n, kcal, n)) need.set(key, (need.get(key) ?? 0) + qty);
    // A third short is far past the rounding of a package.
    return [...need].filter(([key, qty]) => s.stock?.[key]?.unit === "g" && !isStapleName(s.stock[key].name) && s.stock[key].qty < 0.67 * qty && !asks.has(key)).map(([key]) => key);
  };
  const tickAll = (s: AppState, week: number, today: string) => groceryItems(s, week, today).filter((i) => !i.checked).reduce((all, row) => toggleGroceryItem(all, week, row.key, today), s);
  const eatDays = (s: AppState, from: number, to: number) =>
    s.plan.slice(from - 1, to).reduce((all, d) => d.meals.reduce((state, m) => setEaten(state, d.date, m.slot, true), all), s);

  it("asks for more when a swap late in the week needs it", () => {
    for (const style of styles) for (const today of [5, 6]) {
      const s = eatDays(tickAll(person({ style }), 0, START), 1, today - 1);
      const before = new Set(silent(s, at(today)));
      for (const slot of ["breakfast", "lunch", "dinner"] as const) {
        const { have, one, rest } = swapGroups(s, at(today), slot, at(today));
        for (const choice of [...have, ...one, ...rest].filter((_, i) => i % 3 === 0)) {
          const swapped = putMeal(s, at(today), slot, choice.meal.id);
          expect(silent(swapped, at(today)).filter((key) => !before.has(key)), `${style} day ${today} ${choice.meal.id}`).toEqual([]);
        }
      }
    }
  });
  it("doesn't promise the rest of a package to two weeks", () => {
    const s = tickAll(tickAll(person(), 0, START), 1, START);
    expect(silent(s, START)).toEqual([]);
    for (const day of s.plan.slice(0, 14)) for (const choice of swapGroups(s, day.date, "dinner", START).rest.slice(0, 3)) {
      expect(silent(putMeal(s, day.date, "dinner", choice.meal.id), START), `day ${day.dayNumber} ${choice.meal.id}`).toEqual([]);
    }
  });
  it("leaves another week's food at home when a half-eaten week is unchecked", () => {
    for (const style of styles) {
      const both = tickAll(tickAll(person({ style }), 0, START), 1, START);
      const eaten = eatDays(both, 1, 3);
      const back = clearGroceries(eaten, 0, at(4));
      const ahead = foodsAhead(eaten.plan, at(4), 1, () => ({ calorieTarget: eaten.targets!.calorieTarget, proteinFloorG: eaten.targets!.proteinFloorG }), 1);
      for (const [key, item] of Object.entries(eaten.stock!)) {
        const line = item.lists?.[1];
        if (!line) continue;
        expect(bought(back, key), `${style} ${item.name}`).toBeGreaterThanOrEqual(Math.min(item.qty, line.bought, ahead.get(key) ?? 0) - 0.02);
      }
      // Next week counted on the rest of a package that went back: its list says so, and nothing asks twice after ticking again.
      expect(silent(back, at(4))).toEqual([]);
      const again = tickAll(back, 0, at(4));
      // Food past its best by then starts over, so it is left out.
      expect(silent(again, at(4)).filter((key) => again.stock![key].boughtOn === START)).toEqual([]);
      const full = tickAll(again, 1, at(4));
      expect([...more(full, 0, at(4)), ...more(full, 1, at(4))]).toEqual([]);
      // A week that is over keeps nothing back: this week's food leaves with its tick.
      const later = eatDays(both, 1, 7);
      for (const [key, item] of Object.entries(clearGroceries(later, 1, at(8)).stock!)) {
        expect(item.qty, `${style} ${item.name}`).toBeLessThanOrEqual(Math.max(0, bought(later, key) - (later.stock![key].lists?.[1]?.bought ?? 0)) + 0.02);
      }
    }
  });
  it("brings back older food, with its own date, when a tick on it is taken back", () => {
    const s = person();
    const item = groceryItems(s, 0, START).find((i) => i.aisle === "meat_deli" && !isStapleName(i.name) && groceryItems(s, 2, START).some((j) => j.key === i.key))!;
    const one = toggleGroceryItem(s, 0, item.key, START);
    const late = at(12);
    const two = toggleGroceryItem(one, 2, item.key, late);
    expect(two.stock![item.food.key].boughtOn).toBe(late);
    expect(isAppState(two)).toBe(true);
    const back = toggleGroceryItem(two, 2, item.key, late);
    expect(back.stock![item.food.key]).toMatchObject({ qty: one.stock![item.food.key].qty, boughtOn: START });
  });
  it("works for a line an older app ticked", () => {
    const s = person();
    const old = { ...s, stock: {}, groceryChecks: Object.fromEntries(groceryItems(s, 1, START).map((i) => [checkKey(1, i.key), true])) };
    const home = doneShopping(old, 1, START).state;
    const bare = { ...home, stock: Object.fromEntries(Object.entries(home.stock!).map(([key, { lists: _lists, ...item }]) => [key, item])) };
    expect(more(bare, 1, START)).toEqual([]);
    let next: AppState = bare;
    const options = swapGroups(bare, at(9), "dinner", START).rest;
    next = putMeal(next, at(9), "dinner", options[0].meal.id);
    for (const row of more(next, 1, START)) next = toggleGroceryItem(next, 1, row.key, START);
    expect(more(next, 1, START)).toEqual([]);
  });
  it("lists the same amounts as before for somebody who shops week by week", () => {
    const s = person();
    for (let week = 0; week < 4; week++) {
      const plain = buildGroceryList(s.plan, week, {}, () => s.targets!.calorieTarget).map((i) => i.key);
      expect(groceryItems(s, week, START).map((i) => i.key)).toEqual(plain);
    }
  });
});

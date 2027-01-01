import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { FAST_FOOD } from "@/lib/data/library";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { fastFoodAllowed, passesDietFilter, getMeal } from "@/lib/plan";
import { isMoreKey } from "@/lib/groceries";
import { ateSomethingElse, groceryItems, planEatingOut, putMeal, restoreDay, setEaten, swapGroups, tidyKitchen, toggleGroceryItem, undoOffPlan } from "@/lib/kitchen";
import { dislikesOnPlate } from "@/lib/dislikedPlan";
import { swapOutSlow } from "@/lib/quickPlan";
import { readSaved } from "@/lib/storage/localStorageAdapter";
import { emptyState } from "@/lib/state";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, MealSlot } from "@/lib/types";
import { person, START, type DietPreference } from "./foodState";

/**
 * A plate in the fridge must never be forgotten: whatever somebody taps, in whatever order, last night's dinner for two
 * keeps its "Refrigerate" note and today's lunch its "165°F" note for as long as that lunch is on the plan, and the app
 * never plans something else in its place by itself.
 */

const RUNS = Number(process.env.PLATE_RUNS ?? 6);
const STEPS = 28;
const at = (n: number) => addDays(START, n - 1);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const mealOn = (s: AppState, day: number, slot: MealSlot) => s.plan[day - 1].meals.find((m) => m.slot === slot)!;

function random(seed: number) {
  let a = seed * 2654435761;
  return (n: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

function play(style: DietPreference, seed: number, startLb: number) {
  const pick = random(seed);
  let s = person({ style, startLb, goalLb: startLb - 25 });
  const pairs = s.plan.filter((d) => d.meals.some((m) => m.batchRole === "cook")).map((d) => d.dayNumber);
  const day = pairs[pick(pairs.length)];
  const dish = mealOn(s, day, "dinner").mealId;
  let today = at(day);
  const undo: { last?: (state: AppState) => AppState } = {};
  const log: string[] = [`${style} ${startLb} lb, seed ${seed}, day ${day}, ${dish}`];
  s = setEaten(s, at(day), "dinner", true);

  /** The plate is in the fridge, and its lunch is still what is planned under any order. */
  const waiting = (state: AppState) => mealOn(state, day, "dinner").eaten && mealOn(state, day, "dinner").mealId === dish && !mealOn(state, day, "dinner").fastFoodOrderId
    && mealOn(state, day + 1, "lunch").mealId === dish && !mealOn(state, day + 1, "lunch").eaten;
  const check = () => {
    const [dinner, lunch] = [mealOn(s, day, "dinner"), mealOn(s, day + 1, "lunch")];
    // Whatever tomorrow's lunch is now, the plate that was put away keeps its note.
    if (dinner.eaten && dinner.mealId === dish && !dinner.fastFoodOrderId) expect(dinner.batchRole, log.join("\n")).toBe("cook");
    if (waiting(s) && !lunch.fastFoodOrderId) {
      expect(dinner.batchRole, log.join("\n")).toBe("cook");
      expect(lunch.batchRole, log.join("\n")).toBe("leftover");
    }
    for (const d of s.plan.slice(day - 1, day + 2)) expect(new Set(d.meals.map((m) => m.mealId)).size, `${log.join("\n")}\ntwice on day ${d.dayNumber}`).toBe(d.meals.length);
    // The same after a sync, a reload, and on another phone.
    const same = fromEntries(clone(toEntries(s)), s);
    expect(same.plan, log.join("\n")).toEqual(s.plan);
    expect(readSaved(JSON.stringify(s))!.state.plan, log.join("\n")).toEqual(s.plan);
  };
  const rebuild = (change: Partial<NonNullable<AppState["profile"]>>, prefs?: Parameters<typeof rebuildUpcomingPlan>[3]) => {
    const made = rebuildUpcomingPlan(s, today, { ...s.profile!, ...change }, prefs);
    if (typeof made !== "string") s = swapOutSlow(made, today);
  };
  check();
  for (let step = 0; step < STEPS; step++) {
    const before = s;
    const lunchToday = today === at(day + 1);
    const on = lunchToday || pick(2) ? day + 1 : day;
    const slot = (["breakfast", "lunch", "dinner", "snack"] as const)[pick(4)];
    if (!s.plan[on - 1].meals.some((m) => m.slot === slot)) continue;
    const planned = mealOn(s, on, slot);
    /** The person chose something else for that lunch, so it may go. */
    let chose = false;
    const keepUndo = () => { const { plan, stock, offPlan } = s; const d = plan[on - 1]; undo.last = (state) => restoreDay(state, d, stock, offPlan); };
    const action = pick(12);
    const orders = FAST_FOOD.filter((o) => fastFoodAllowed(o, s.profile!.dietPreference));
    const order = orders[pick(orders.length)];
    if (action === 0) { log.push(`day ${on} ${slot} tick ${!planned.eaten}`); s = setEaten(s, at(on), slot, !planned.eaten); }
    else if (action === 1) { log.push("dinner unticked and ticked"); s = setEaten(setEaten(s, at(day), "dinner", false), at(day), "dinner", true); }
    else if (action === 2) {
      const { have, one, rest } = swapGroups(s, at(on), slot, today);
      const choice = [...have, ...one, ...rest][pick(12)];
      if (!choice) continue;
      keepUndo(); chose = slot === "lunch" && on === day + 1; log.push(`day ${on} ${slot} swapped to ${choice.meal.id}`);
      s = putMeal(s, at(on), slot, choice.meal.id);
    }
    else if (action === 3) { log.push("the same dish picked for the lunch"); if (mealOn(s, day + 1, "lunch").mealId === dish || s.plan[day].meals.some((m) => m.mealId === dish)) continue; s = putMeal(s, at(day + 1), "lunch", dish); }
    else if (action === 4 && undo.last) { log.push("undo"); chose = true; s = undo.last(s); undo.last = undefined; }
    else if (action === 5) { keepUndo(); log.push(`day ${on} ${slot} eating out ${order.id}`); if (planned.eaten) continue; s = planEatingOut(s, at(on), slot, order.id); }
    else if (action === 6) { log.push(`day ${on} ${slot} not eating out`); if (!planned.fastFoodOrderId || planned.eaten) continue; s = planEatingOut(s, at(on), slot, undefined); }
    else if (action === 7) { keepUndo(); const id = ["est_small", "est_medium", "est_large"][pick(3)]; log.push(`day ${on} ${slot} ate something else ${id}`); s = ateSomethingElse(s, at(on), slot, { orderId: id }, { today }); }
    else if (action === 8) { log.push(`day ${on} ${slot} back to the plan`); s = undoOffPlan(s, at(on), slot, today); }
    else if (action === 9) { const quick = pick(2) === 1; log.push(`quick meals ${quick}`); rebuild({ quickMeals: quick || undefined }); }
    else if (action === 10) { const likes = [["shrimp"], ["salmon", "rice"], []][pick(3)]; log.push(`likes ${likes}`); rebuild({}, { foodLikes: likes }); }
    else if (action === 11 && !lunchToday && pick(3) === 0) { log.push("next morning"); today = at(day + 1); }
    else continue;
    if (waiting(before) && !chose && mealOn(s, day, "dinner").eaten && mealOn(s, day, "dinner").mealId === dish && !mealOn(s, day, "dinner").fastFoodOrderId) {
      expect(mealOn(s, day + 1, "lunch").mealId, `the app changed the lunch by itself:\n${log.join("\n")}`).toBe(dish);
    }
    check();
  }
}

describe("a plate in the fridge", () => {
  for (const style of ["everything", "chicken_lover", "vegetarian", "beef_lover"] as const) {
    it(`is never forgotten, whatever is tapped (${style})`, () => {
      for (let seed = 1; seed <= RUNS; seed++) play(style, seed, [150, 180, 230][seed % 3]);
    }, 300_000);
  }

  it("comes back when a dislike or an eating style is taken back", () => {
    const s = person();
    for (const d of s.plan.filter((x) => x.meals.some((m) => m.batchRole === "cook")).slice(0, 5)) {
      const ate = setEaten(s, d.date, "dinner", true);
      const dish = mealOn(ate, d.dayNumber, "dinner");
      const again = (state: AppState, change: object, prefs?: Parameters<typeof rebuildUpcomingPlan>[3]) => {
        const made = rebuildUpcomingPlan(state, d.date, { ...state.profile!, ...change }, prefs);
        if (typeof made === "string") throw new Error(made);
        return made;
      };
      const meatless = again(ate, { dietPreference: "vegetarian" });
      const lunch = mealOn(meatless, d.dayNumber + 1, "lunch");
      expect(passesDietFilter(getMeal(lunch.mealId), "vegetarian")).toBe(true);
      const disliked = again(ate, {}, { foodDislikes: ["beef", "chicken"] });
      expect(dislikesOnPlate(mealOn(disliked, d.dayNumber + 1, "lunch"), ["beef", "chicken"])).toEqual([]);
      for (const back of [again(meatless, { dietPreference: "everything" }), again(disliked, {}, { foodDislikes: [] })]) {
        expect(mealOn(back, d.dayNumber, "dinner").originalMealId).toBe(dish.mealId);
        if (mealOn(back, d.dayNumber + 1, "lunch").mealId !== dish.mealId) continue;
        expect(mealOn(back, d.dayNumber + 1, "lunch").batchRole).toBe("leftover");
        expect(mealOn(back, d.dayNumber, "dinner").batchRole).toBe("cook");
      }
    }
  });

  it("isn't made bigger than what was put away", () => {
    for (const startLb of [140, 180, 240]) {
      const s = person({ startLb, goalLb: startLb - 20 });
      for (const d of s.plan.filter((x) => x.meals.some((m) => m.batchRole === "cook"))) {
        const ate = setEaten(s, d.date, "dinner", true);
        const next = at(d.dayNumber + 1);
        const plain = planEatingOut(planEatingOut(ate, next, "breakfast", "est_small"), next, "breakfast", undefined);
        for (const id of ["est_small", "est_medium", "est_large"]) {
          const after = mealOn(ateSomethingElse(ate, next, "breakfast", { orderId: id }, { today: next }), d.dayNumber + 1, "lunch");
          expect(after).toMatchObject({ mealId: mealOn(ate, d.dayNumber, "dinner").mealId, batchRole: "leftover" });
          expect(after.portion!).toBeLessThanOrEqual((mealOn(plain, d.dayNumber + 1, "lunch").portion ?? 99) + 1e-9);
        }
      }
    }
  });
});

describe("food bought for a later week", () => {
  it("is asked for again when it's eaten early", () => {
    for (const style of ["everything", "chicken_lover", "vegetarian", "beef_lover"] as const) {
      // Week 1 was never ticked, week 2 was, and week 1's meals ate from it.
      let s = person({ style });
      for (const row of groceryItems(s, 1, START)) s = toggleGroceryItem(s, 1, row.key, START);
      for (const d of s.plan.slice(0, 7)) for (const m of d.meals) s = setEaten(s, d.date, m.slot, true);
      const rows = groceryItems(s, 1, at(8));
      const asks = new Set(rows.filter((i) => !i.checked).map((i) => i.food.key));
      const need = new Map(groceryItems(s, 1, at(8)).filter((i) => i.checked).map((i) => [i.food.key, i.covers!]));
      const gone = [...need].filter(([key, qty]) => s.stock?.[key]?.unit === "g" && s.stock[key].qty < 0.6 * qty);
      expect(gone.length, style).toBeGreaterThan(0);
      expect(gone.filter(([key]) => !asks.has(key)), style).toEqual([]);
      // One tap each, and the list is done.
      for (const row of rows.filter((i) => !i.checked)) s = toggleGroceryItem(s, 1, row.key, at(8));
      expect(groceryItems(s, 1, at(8)).filter((i) => !i.checked)).toEqual([]);
    }
  });
});

/** Each of these went wrong once, in a review of this fix. */
describe("a dinner cooked for one", () => {
  const pairDay = (s: AppState) => s.plan.find((d) => d.meals.some((m) => m.batchRole === "cook"))!.dayNumber;
  const otherPhone = (s: AppState) => fromEntries(clone(toEntries(s)), { ...emptyState(), access: "paid" });
  const anotherLunch = (s: AppState, day: number) => swapGroups(s, at(day), "lunch", at(day - 1)).rest[0].meal.id;

  it("claims no second plate on another phone when the dish is picked for the next lunch", () => {
    let tried = 0;
    for (const style of ["everything", "beef_lover", "vegetarian"] as const) {
      const s = person({ style });
      for (const d of s.plan.slice(0, 13).filter((x) => x.dayNumber % 7 && !x.meals.some((m) => m.batchRole === "cook"))) {
        const dish = mealOn(s, d.dayNumber, "dinner").mealId;
        const again = putMeal(setEaten(s, d.date, "dinner", true), at(d.dayNumber + 1), "lunch", dish);
        for (const phone of [again, otherPhone(again), readSaved(JSON.stringify(again))!.state]) {
          expect(mealOn(phone, d.dayNumber + 1, "lunch")).toMatchObject({ mealId: dish });
          expect(mealOn(phone, d.dayNumber + 1, "lunch").batchRole).toBeUndefined();
        }
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(6);
  });

  it("isn't taken for two because of an earlier tick by mistake", () => {
    const s = person();
    const day = pairDay(s);
    const dish = mealOn(s, day, "dinner").mealId;
    const mistake = setEaten(setEaten(s, at(day), "dinner", true), at(day), "dinner", false);
    const one = setEaten(putMeal(mistake, at(day + 1), "lunch", anotherLunch(mistake, day + 1)), at(day), "dinner", true);
    expect(one.cooked![at(day)]).toEqual({ mealId: dish, plates: 1 });
    expect(mealOn(putMeal(one, at(day + 1), "lunch", dish), day + 1, "lunch").batchRole).toBeUndefined();
  });

  it("stays for one when something else at breakfast is undone", () => {
    const s = person();
    const day = pairDay(s);
    const swapped = setEaten(putMeal(s, at(day + 1), "lunch", anotherLunch(s, day + 1)), at(day), "dinner", true);
    const back = restoreDay(swapped, s.plan[day], swapped.stock);
    const undone = undoOffPlan(ateSomethingElse(back, at(day), "breakfast", { orderId: "est_medium" }, { today: at(day) }), at(day), "breakfast", at(day));
    expect(undone.cooked![at(day)].plates).toBe(1);
    expect(mealOn(undone, day, "dinner").batchRole).toBeUndefined();
  });

  it("keeps both notes on another phone when a dinner for two was swapped away and picked again", () => {
    const s = person();
    const day = pairDay(s);
    const dish = mealOn(s, day, "dinner").mealId;
    const ate = setEaten(s, at(day), "dinner", true);
    const other = swapGroups(ate, at(day), "dinner", at(day)).rest[0].meal.id;
    const again = setEaten(putMeal(putMeal(ate, at(day), "dinner", other), at(day), "dinner", dish), at(day), "dinner", true);
    for (const phone of [again, otherPhone(again)]) {
      expect(mealOn(phone, day, "dinner").batchRole).toBe("cook");
      expect(mealOn(phone, day + 1, "lunch").batchRole).toBe("leftover");
    }
  });

  it("never costs somebody their plan when the record is damaged", () => {
    const s = setEaten(person(), at(1), "dinner", true);
    for (const cooked of [null, 3, { "2027-01-04": { mealId: "el022", plates: 3 } }, { x: null }]) expect(readSaved(JSON.stringify({ ...s, cooked }))?.state.planId).toBe("p");
  });
});

describe("food at home", () => {
  it("bought today is fresh today, and is there until its week is over", () => {
    for (const style of ["everything", "chicken_lover", "vegetarian", "beef_lover"] as const) {
      let s = person({ style });
      const tickAll = (week: number, day: number) => {
        for (const row of groceryItems(s, week, at(day))) if (!row.checked) s = toggleGroceryItem(s, week, row.key, at(day));
      };
      for (let day = 1; day <= 21; day++) {
        s = tidyKitchen(s, at(day));
        if (day === 1) tickAll(0, day);
        if (day === 5) tickAll(1, day);
        if (day === 12) tickAll(2, day);
        if (day === 5) expect(swapGroups(s, at(5), "dinner", at(5)).have.length, style).toBeGreaterThan(0);
        // Everything was ticked and nothing was swapped, so nothing that was bought is asked for again.
        if (day > 12) expect(groceryItems(s, 2, at(day)).filter((row) => isMoreKey(row.key)).map((row) => row.name), `${style} day ${day}`).toEqual([]);
        for (const m of s.plan[day - 1].meals) s = setEaten(s, at(day), m.slot, true);
      }
    }
  });

  it("asks a list from before this release for what is missing, once", () => {
    for (const style of ["everything", "chicken_lover", "beef_lover"] as const) {
      for (const day of [4, 5, 6, 7]) {
        let s = person({ style });
        for (const row of groceryItems(s, 0, START)) s = toggleGroceryItem(s, 0, row.key, START);
        for (let d = 1; d < day; d++) for (const m of s.plan[d - 1].meals) s = setEaten(s, at(d), m.slot, true);
        for (const row of groceryItems(s, 1, at(day))) s = toggleGroceryItem(s, 1, row.key, at(day));
        const old = { ...s, stock: Object.fromEntries(Object.entries(s.stock!).map(([key, { lists: _lists, ...item }]) => [key, item])) };
        const more = (week: number) => groceryItems(old, week, at(day)).filter((row) => !row.checked).map((row) => row.food.key);
        expect(more(0), `${style} day ${day}`).toEqual([]);
      }
    }
  });
});

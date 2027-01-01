import { describe, expect, it } from "vitest";
import { targetsOn } from "@/lib/checkin";
import { addDays } from "@/lib/dates";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { anyBoughtFor, buildGroceryList, foodsAhead, isMoreKey, weekIndexFor } from "@/lib/groceries";
import { clearGroceries, doneShopping, groceryItems, keepTicks, putMeal, setEaten, swapGroups, toggleGroceryItem } from "@/lib/kitchen";
import { bestBy } from "@/lib/logic/inventory";
import { isStapleName } from "@/lib/logic/storeFoods";
import { swapOutSlow } from "@/lib/quickPlan";
import { isAppState } from "@/lib/storage/validate";
import type { AppState } from "@/lib/types";
import { person, START, type DietPreference } from "./foodState";

/**
 * Shopping, eating, swapping and rebuilding in any order: one tap ticks one row, food the meals still need is always asked
 * for, food at home never is, and a new plan only takes the ticks of foods that are needed more, or no longer.
 */

const RUNS = Number(process.env.SHOP_RUNS ?? 4);
const STEPS = 22;
const at = (n: number) => addDays(START, n - 1);

function random(seed: number) {
  let a = seed * 2654435761;
  return (n: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

function shop(style: DietPreference, seed: number) {
  const pick = random(seed);
  let s = person({ style, startLb: [150, 180, 230][seed % 3], goalLb: 130 });
  let day = 1;
  const log = [`${style}, seed ${seed}`];
  const why = () => log.join("\n");
  const kcal = () => ({ calorieTarget: s.targets!.calorieTarget, proteinFloorG: s.targets!.proteinFloorG });
  const list = (state: AppState, week: number) => groceryItems(state, week, at(day));

  const tap = (week: number, key: string) => {
    const before = s;
    const row = list(s, week).find((i) => i.key === key)!;
    s = toggleGroceryItem(s, week, key, at(day));
    expect(list(s, week).find((i) => i.key === key && !i.checked), `${why()}\ntapped week ${week + 1} ${row.name}, still there`).toBeUndefined();
    if (isMoreKey(key)) return;
    const back = toggleGroceryItem(s, week, key, at(day));
    expect(list(back, week).map((i) => [i.key, i.qty, i.checked]), `${why()}\n${row.name} ticked and unticked`).toEqual(list(before, week).map((i) => [i.key, i.qty, i.checked]));
    const amount = (state: AppState) => { const food = state.stock?.[row.food.key]; return food?.qty ? [food.qty, food.boughtOn, food.frozenOn] : []; };
    expect(amount(back), `${why()}\n${row.name} ticked and unticked`).toEqual(amount(before));
  };
  const check = () => {
    expect(isAppState(s), why()).toBe(true);
    for (const item of Object.values(s.stock ?? {})) expect(Number.isFinite(item.qty) && item.qty >= 0, why()).toBe(true);
    const from = weekIndexFor(day);
    const ticked = [0, 1, 2, 3, 4].filter((n) => n >= from && anyBoughtFor(s.groceryChecks, s.stock ?? {}, n));
    const asked = new Map<string, number>();
    const need = new Map<string, number>();
    for (const n of ticked) {
      const rows = list(s, n);
      expect(new Set(rows.map((i) => i.key)).size, why()).toBe(rows.length);
      for (const i of rows) {
        expect(i.qty, `${why()}\n${i.name}`).toBeGreaterThan(0);
        if (!i.checked) asked.set(i.food.key, (asked.get(i.food.key) ?? 0) + i.food.qty);
      }
      for (const [key, qty] of foodsAhead(s.plan, at(day), n, kcal, n)) need.set(key, (need.get(key) ?? 0) + qty);
    }
    for (const [key, qty] of need) {
      const food = s.stock?.[key];
      const until = food && bestBy(food);
      if (!food || food.unit !== "g" || isStapleName(food.name) || (until && until < at(day))) continue;
      expect(food.qty + (asked.get(key) ?? 0), `${why()}\nday ${day}: ${food.name}, needs ${Math.round(qty)} g`).toBeGreaterThanOrEqual(0.7 * qty);
    }
  };
  /** What a whole week's meals need of each food, whatever is ticked or at home. */
  const weekNeed = (state: AppState, week: number) => new Map(buildGroceryList(state.plan, week, {}, (date) => targetsOn(state as Parameters<typeof targetsOn>[0], date)).map((i) => [i.key, i.covers ?? 0]));
  /** What the weeks that aren't over ask for of each food at home. */
  const asks = (state: AppState) => {
    const all: Record<string, number> = {};
    for (let week = weekIndexFor(day); week < 5; week++) {
      for (const row of list(state, week)) if (!row.checked && state.stock?.[row.food.key]?.unit === row.food.unit) all[`${week}:${row.food.key}`] = row.food.qty;
    }
    return all;
  };
  const change = (made: AppState, rebuilt: boolean) => {
    const before = s;
    s = keepTicks(before, made, at(day), { rebuilt });
    expect(keepTicks(before, s, at(day), { rebuilt }), `${why()}\na second time`).toEqual(s);
    const amounts = (state: AppState) => Object.entries(state.stock ?? {}).map(([key, food]) => [key, food.qty]);
    expect(amounts(s), `${why()}\nthe kitchen`).toEqual(amounts(made));
    // A cleared tick asks for what its "+more" row would have, and nothing that is at home.
    expect(asks(s), `${why()}\nday ${day}: what is asked for`).toEqual(asks(made));
    for (const full of Object.keys(before.groceryChecks).filter((key) => before.groceryChecks[key])) {
      const [week, key] = [Number(full.split(":")[0]), full.slice(full.indexOf(":") + 1)];
      const [was, is] = [weekNeed(before, week).get(key), weekNeed(s, week).get(key)];
      if (week < weekIndexFor(day) || (is !== undefined && was !== undefined && is <= was)) expect(s.groceryChecks[full], `${why()}\nlost the tick of ${full}`).toBe(true);
      if (week >= weekIndexFor(day) && rebuilt && is === undefined) expect(s.groceryChecks[full], `${why()}\nkept the tick of ${full}`).toBeUndefined();
    }
  };
  for (let step = 0; step < STEPS; step++) {
    const now = weekIndexFor(day);
    const week = Math.min(4, now + pick(3));
    const action = pick(11);
    if (action <= 1) { const rows = list(s, week); if (!rows.length) continue; const row = rows[pick(rows.length)]; if (row.checked) continue; log.push(`tick week ${week + 1} ${row.key}`); tap(week, row.key); }
    else if (action === 2) { log.push(`day ${day}: tick all of week ${week + 1}`); for (const row of list(s, week)) if (!row.checked) s = toggleGroceryItem(s, week, row.key, at(day)); expect(list(s, week).filter((i) => !i.checked), why()).toEqual([]); }
    else if (action === 3 && pick(3) === 0) { log.push(`day ${day}: uncheck week ${week + 1}`); s = clearGroceries(s, week, at(day)); expect(Object.keys(s.groceryChecks).some((key) => key.startsWith(`${week}:`))).toBe(false); }
    else if (action === 4) { log.push("done shopping"); s = doneShopping(s, week, at(day)).state; }
    else if (action === 5) {
      const on = Math.min(30, day + pick(9));
      const slot = (["breakfast", "lunch", "dinner"] as const)[pick(3)];
      if (!s.plan[on - 1].meals.some((m) => m.slot === slot)) continue; // Two meals a day.
      const { have, one, rest } = swapGroups(s, at(on), slot, at(day));
      const choice = [...have, ...one, ...rest][pick(20)];
      if (!choice || s.plan[on - 1].meals.find((m) => m.slot === slot)!.eaten) continue;
      log.push(`day ${day}: day ${on} ${slot} to ${choice.meal.id}`);
      change(putMeal(s, at(on), slot, choice.meal.id), false);
    } else if (action >= 9) {
      const profile = s.profile!;
      const quick = pick(4) === 0;
      const answers = [{}, { mealsPerDay: profile.mealsPerDay === 2 ? 3 : 2 } as const, { goalWeightKg: profile.goalWeightKg + 8 }, { quickMeals: quick || undefined }][pick(4)];
      const prefs = [undefined, undefined, { foodDislikes: ["beef"] }, { foodDislikes: [] }][pick(4)];
      const made = rebuildUpcomingPlan(s, at(day), { ...profile, ...answers }, prefs);
      if (typeof made === "string") continue;
      log.push(`day ${day}: rebuilt with ${JSON.stringify({ ...answers, ...prefs })}`);
      change(quick ? swapOutSlow(made, at(day)) : made, true);
    } else if (action <= 7 && day < 27) { log.push(`ate day ${day}`); for (const m of s.plan[day - 1].meals) s = setEaten(s, at(day), m.slot, true); day += 1; }
    else { const m = s.plan[day - 1].meals[0]; log.push(`day ${day}: ${m.slot} ticked and unticked`); if (m.eaten) continue; s = setEaten(setEaten(s, at(day), m.slot, true), at(day), m.slot, false); }
    check();
  }
}

describe("shopping in any order", () => {
  for (const style of ["everything", "chicken_lover", "vegetarian", "beef_lover"] as const) {
    it(`always asks for what's missing, once (${style})`, () => {
      for (let seed = 1; seed <= RUNS; seed++) shop(style, seed);
    }, 300_000);
  }
});

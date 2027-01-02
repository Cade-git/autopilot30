/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/groceries",
  useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { applyCycleAdaptation } from "@/lib/adaptation";
import { targetsOn } from "@/lib/checkin";
import { STORAGE_KEY } from "@/lib/config";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, buildPersonalizedPlan, rebuildUpcomingPlan } from "@/lib/demoPlan";
import { createStalledDemoState } from "@/lib/demoSeed";
import { checkKey, isMoreKey } from "@/lib/groceries";
import { ateSomethingElse, groceryItems, keepTicks, putMeal, setEaten, swapGroups, toggleGroceryItem, undoChange, undoOffPlan } from "@/lib/kitchen";
import { isStockItem } from "@/lib/logic/inventory";
import { isStapleName } from "@/lib/logic/storeFoods";
import { getMeal } from "@/lib/plan";
import { AppProvider, useApp } from "@/lib/store";
import { changesSince, toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { person, START } from "./foodState";

/** Grocery ticks when the plan changes: kept while nothing more is needed, cleared when it is, and food at home always counts. */

const at = (n: number) => addDays(START, n - 1);
const rows = (s: AppState, week = 0, day = 1) => groceryItems(s, week, at(day));
const tickAll = (s: AppState, weeks: number[], day = 1) =>
  weeks.reduce((state, week) => rows(state, week, day).reduce((next, row) => toggleGroceryItem(next, week, row.key, at(day)), state), s);
/** Everything of one week ticked on START, whichever day of the plan that is. */
const tickWeek = (s: AppState, week: number) => groceryItems(s, week, START).reduce((next, row) => toggleGroceryItem(next, week, row.key, START), s);
const ticks = (s: AppState) => Object.keys(s.groceryChecks).filter((key) => s.groceryChecks[key]);
const amounts = (s: AppState) => Object.fromEntries(Object.entries(s.stock ?? {}).map(([key, food]) => [key, food.qty]));
const rebuilt = (s: AppState, day: number, change: object = {}, prefs?: Parameters<typeof rebuildUpcomingPlan>[3]) => {
  const made = rebuildUpcomingPlan(s, at(day), { ...s.profile!, ...change }, prefs);
  if (typeof made === "string") throw new Error(made);
  return keepTicks(s, made, at(day), { rebuilt: true });
};
/** The plan with one meal needing `times` as much of everything. */
const withPortion = (s: AppState, date: string, times: number): AppState => ({
  ...s, plan: s.plan.map((d) => (d.date !== date ? d : { ...d, meals: d.meals.map((m) => ({ ...m, portion: times })) })),
});

describe("a plan that is made again", () => {
  it("keeps every tick when the answers are the same", () => {
    const s = tickAll(person(), [0, 1]);
    for (const day of [1, 4]) {
      const next = rebuilt(s, day);
      expect(ticks(next)).toEqual(ticks(s));
      expect(next.stock).toEqual(s.stock);
    }
  });

  it("asks again only for foods it needs more of, for what is missing, and keeps the kitchen", () => {
    const s = tickAll(person(), [0, 1]);
    let raised = 0;
    let dropped = 0;
    for (const [change, prefs] of [[{ dietPreference: "vegetarian" }], [{}, { foodDislikes: ["beef"] }], [{ mealsPerDay: 2 }], [{ goalWeightKg: 78 }]] as [object, { foodDislikes: string[] }?][]) {
      const next = rebuilt(s, 1, change, prefs);
      expect(amounts(next)).toEqual(amounts(s));
      for (const week of [0, 1]) {
        const was = new Map(rows(s, week).map((row) => [row.key, row]));
        const is = new Map(rows(next, week).map((row) => [row.key, row]));
        for (const [key, old] of was) {
          const row = is.get(key);
          const kept = next.groceryChecks[checkKey(week, key)] === true;
          // In the list still, and no more of it than before.
          if (row?.checked) expect(kept).toBe(true);
          if (row && row.covers! <= old.covers!) expect(row.checked, key).toBe(true);
          if (row && !row.checked) {
            raised += 1;
            expect(row.covers!, key).toBeGreaterThan(old.covers!);
            // Only the difference to what is at home.
            if (!isStapleName(row.food.name)) expect(row.food.qty, key).toBeLessThan(row.covers! * 1.5 + 500);
          }
          if (!row && !kept) dropped += 1;
        }
        expect([...is.keys()].filter(isMoreKey)).toEqual([]);
      }
      // Buying what it asks for leaves nothing to ask.
      const bought = [0, 1].reduce((state, week) => rows(state, week).filter((row) => !row.checked).reduce((n, row) => toggleGroceryItem(n, week, row.key, at(1)), state), next);
      for (const week of [0, 1]) expect(rows(bought, week).filter((row) => !row.checked)).toEqual([]);
    }
    expect(raised).toBeGreaterThan(5);
    expect(dropped).toBeGreaterThan(5);
  });

  it("holds every week against the ticks there were, not against the ones already cleared", () => {
    const s = tickAll(person(), [0, 1]);
    const more = { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, portion: 4 })) })) };
    const next = keepTicks(s, more, START, { rebuilt: true });
    for (const week of [0, 1]) {
      const tracked = rows(s, week).filter((row) => s.stock![row.food.key] && !isStapleName(row.food.name));
      const stillTicked = tracked.filter((row) => next.groceryChecks[checkKey(week, row.key)]).map((row) => row.key);
      // What stays ticked with so much more needed is what a package already covered.
      for (const key of stillTicked) expect(rows(next, week).some((row) => row.food.key === key && !row.checked), key).toBe(false);
      // Bought for both weeks and short in both: clearing the first must not leave the second looking covered.
      for (const key of ["chicken breast", "ground beef"]) {
        expect(s.groceryChecks[checkKey(week, key)], key).toBe(true);
        expect(stillTicked).not.toContain(key);
      }
    }
  });

  it("drops the tick of a food no meal uses any more, and that food stays at home", () => {
    const s = tickAll(person(), [0]);
    const next = rebuilt(s, 1, { dietPreference: "vegetarian" });
    const gone = rows(s).filter((row) => row.food.aisle === "meat_deli" && !rows(next).some((r) => r.key === row.key));
    expect(gone.length).toBeGreaterThan(0);
    for (const row of gone) {
      expect(next.groceryChecks).not.toHaveProperty([checkKey(0, row.key)]);
      expect(next.stock![row.food.key].qty).toBe(s.stock![row.food.key].qty);
    }
  });

  it("leaves past weeks alone", () => {
    const s = tickAll(person(), [0]);
    const next = rebuilt(s, 9, { dietPreference: "vegetarian" });
    expect(ticks(next)).toEqual(ticks(s));
  });

  it("judges staples and ticks from an older app by the line itself", () => {
    const base = person();
    const all = rows(base).map((row) => [checkKey(0, row.key), true] as const);
    const old: AppState = { ...base, stock: undefined, groceryChecks: Object.fromEntries(all) };
    expect(keepTicks(old, withPortion(old, START, 1), START, { rebuilt: true }).stock).toBeUndefined();
    const more = withPortion(old, START, 4);
    const next = keepTicks(old, more, START);
    const was = new Map(rows(old).map((row) => [row.key, row]));
    let cleared = 0;
    for (const row of rows({ ...more, groceryChecks: old.groceryChecks })) {
      const rose = row.food.qty > was.get(row.key)!.food.qty;
      expect(!next.groceryChecks[checkKey(0, row.key)], row.key).toBe(rose);
      cleared += Number(rose);
    }
    expect(cleared).toBeGreaterThan(0);
    expect(cleared).toBeLessThan(all.length);
  });

  it("asks again for food that was eaten while less of it was needed", () => {
    const s = tickAll(person(), [1]);
    const item = rows(s, 1).find((row) => s.stock![row.food.key] && row.food.unit === "g" && !isStapleName(row.food.name))!;
    const less = keepTicks(s, { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, portion: 0.5 })) })) }, START, { rebuilt: true });
    expect(less.groceryChecks[checkKey(1, item.key)]).toBe(true);
    const eaten = { ...less, stock: { ...less.stock, [item.food.key]: { ...less.stock![item.food.key], qty: 0 } } };
    const again = keepTicks(eaten, { ...eaten, plan: s.plan }, START, { rebuilt: true });
    expect(rows(again, 1).some((row) => row.food.key === item.food.key && !row.checked)).toBe(true);
  });
});

describe("food at home past its best-by estimate", () => {
  /** Week 1 bought on day 1 and eaten through day 3, so raw meat is past its estimate on day 4. */
  const midweek = () => s0.plan.slice(0, 3).reduce((state, day) => day.meals.reduce((next, m) => setEaten(next, day.date, m.slot, true), state), s0);
  const s0 = tickAll(person(), [0]);
  const unticked = (s: AppState) => new Map(rows(s, 0, 4).filter((row) => !row.checked && s.stock?.[row.food.key]).map((row) => [row.food.key, row.food.qty]));
  const swaps = (s: AppState) => swapGroups(s, at(4), "lunch", at(4)).rest.map((choice) => {
    const made = putMeal(s, at(4), "lunch", choice.meal.id);
    return { made, next: keepTicks(s, made, at(4)) };
  });
  const clearedKeys = (before: AppState, after: AppState) => ticks(before).filter((key) => !after.groceryChecks[key]).map((key) => key.slice(2));

  it("is not asked for again when a swap takes its tick", () => {
    const s = midweek();
    let old = 0;
    for (const { made, next } of swaps(s)) {
      expect(unticked(next)).toEqual(unticked(made));
      for (const key of clearedKeys(s, next)) {
        const row = rows(next, 0, 4).find((r) => r.key === key)!;
        if (row.food.aisle === "meat_deli" && s.stock![key]?.qty) old += 1;
      }
    }
    expect(old).toBeGreaterThan(0);
  });

  it("is not asked for when a rebuild is taken back", () => {
    const s = midweek();
    const two = rebuilt(s, 4, { mealsPerDay: 2 });
    expect(clearedKeys(s, two).length).toBeGreaterThan(0);
    const back = keepTicks(two, { ...two, plan: s.plan, profile: s.profile, targets: s.targets }, at(4), { rebuilt: true });
    expect([...unticked(back).keys()]).toEqual([]);
  });

  it("stays when the second purchase is ticked, and when that tick is taken back", () => {
    const s = midweek();
    let tried = 0;
    for (const { next } of swaps(s)) {
      for (const key of clearedKeys(s, next).filter((k) => next.stock?.[k])) {
        const row = rows(next, 0, 4).find((r) => r.key === key)!;
        const bought = toggleGroceryItem(next, 0, key, at(4));
        expect(bought.stock![key].qty, key).toBeCloseTo(next.stock![key].qty + row.food.qty, 1);
        expect(rows(bought, 0, 4).filter((r) => r.food.key === key).map((r) => r.checked)).toEqual([true]);
        expect(isStockItem(bought.stock![key])).toBe(true);
        // Something else happened to the food in between, so the exact amount from before is no longer known.
        const { last: _last, ...item } = bought.stock![key];
        for (const state of [bought, { ...bought, stock: { ...bought.stock, [key]: item } }]) {
          const back = toggleGroceryItem(state, 0, key, at(4));
          expect(back.stock![key].qty, key).toBeCloseTo(next.stock![key].qty, 1);
          expect(rows(back, 0, 4).find((r) => r.key === key)).toEqual(row);
        }
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(0);
  });
});

describe("one meal swapped", () => {
  it("clears a tick that no longer covers it, and Undo brings it back", () => {
    const s = tickAll(person(), [0]);
    let cleared = 0;
    for (const day of s.plan.slice(0, 7)) {
      for (const choice of swapGroups(s, day.date, "dinner", START).rest.slice(0, 3)) {
        const next = keepTicks(s, putMeal(s, day.date, "dinner", choice.meal.id), START);
        // A food nobody needs now keeps its tick: the swap may be taken back.
        for (const row of rows(s)) if (!rows(next).some((r) => r.food.key === row.food.key)) expect(next.groceryChecks[checkKey(0, row.key)], row.key).toBe(true);
        cleared += ticks(s).length - ticks(next).length;
        const back = undoChange(next, s, next, day.date);
        expect(back.groceryChecks).toEqual(s.groceryChecks);
        expect(rows(back)).toEqual(rows(s));
      }
    }
    expect(cleared).toBeGreaterThan(0);
  });

  describe("taken back after something else was done", () => {
    const s = tickAll(person(), [0]);
    const swapsOf = (from: AppState) => from.plan.slice(0, 7).flatMap((day) => (["breakfast", "lunch", "dinner"] as const).map((slot) => {
      const made = keepTicks(from, putMeal(from, day.date, slot, swapGroups(from, day.date, slot, START).rest[0].meal.id), START);
      return { day, slot, made };
    }));

    it("leaves a food ticked since ticked, and at home", () => {
      for (const { day, made } of swapsOf(person())) {
        const row = rows(made)[0];
        const bought = toggleGroceryItem(made, 0, row.key, START);
        const back = undoChange(bought, person(), made, day.date);
        expect(ticks(back)).toEqual(ticks(bought));
        expect(back.stock).toEqual(bought.stock);
        expect(back.plan).toEqual(person().plan);
      }
    });

    it("leaves a food unticked since unticked, also once a sync has dropped the key", () => {
      for (const { day, made } of swapsOf(s)) {
        const key = checkKey(0, rows(made).find((row) => row.checked)!.key);
        const { [key]: _gone, ...groceryChecks } = made.groceryChecks;
        for (const checks of [groceryChecks, { ...groceryChecks, [key]: false }]) {
          expect(ticks(undoChange({ ...made, groceryChecks: checks }, s, made, day.date))).not.toContain(key);
        }
      }
    });

    it("leaves a meal eaten since eaten, and its food used once", () => {
      for (const { day, slot, made } of swapsOf(s)) {
        const other = slot === "breakfast" ? "dinner" : "breakfast";
        const back = undoChange(setEaten(made, day.date, other, true), s, made, day.date);
        const straight = setEaten(s, day.date, other, true);
        expect(back.plan, `${day.date} ${slot}`).toEqual(straight.plan);
        for (const [key, qty] of Object.entries(amounts(straight))) expect(amounts(back)[key], `${day.date} ${slot} ${key}`).toBeCloseTo(qty, 5);
        // The new meal was eaten, and is gone again with the swap: so is the food it took.
        const ate = undoChange(setEaten(made, day.date, slot, true), s, made, day.date);
        expect(ate.plan).toEqual(s.plan);
        for (const [key, qty] of Object.entries(amounts(s))) expect(amounts(ate)[key], `${day.date} ${slot} ${key}`).toBeCloseTo(qty, 5);
      }
    });

    it("leaves a meal taken back since uneaten, and the food it shares with the swapped one right", () => {
      for (const { day, slot } of swapsOf(s)) {
        for (const other of (["breakfast", "lunch", "dinner"] as const).filter((one) => one !== slot)) {
          for (const order of [[slot, other], [other, slot]]) {
            const eaten = order.reduce((state, one) => setEaten(state, day.date, one, true), s);
            const made = keepTicks(eaten, putMeal(eaten, day.date, slot, swapGroups(eaten, day.date, slot, START).rest[0].meal.id), START);
            const back = undoChange(setEaten(made, day.date, other, false), eaten, made, day.date);
            const straight = setEaten(eaten, day.date, other, false);
            const label = `${day.date} ${order.join()} without ${other}`;
            expect(back.plan, label).toEqual(straight.plan);
            expect(back.stock, label).toEqual(straight.stock);
          }
        }
      }
    });
  });

  it("something else eaten and taken back asks for nothing that is at home", () => {
    const s = tickAll(person(), [0]);
    for (const day of s.plan.slice(0, 7)) {
      for (const slot of ["breakfast", "lunch", "dinner"] as const) {
        const ate = keepTicks(s, ateSomethingElse(s, day.date, slot, { orderId: "est_large" }, { today: START }), START);
        const back = keepTicks(ate, undoOffPlan(ate, day.date, slot, START), START);
        expect(rows(back).filter((row) => !row.checked && !isStapleName(row.food.name)).map((row) => row.key), `${day.date} ${slot}`).toEqual([]);
        expect(amounts(back)).toEqual(amounts(s));
      }
    }
  });
});

describe("new answers and a new month", () => {
  const answers = (s: AppState) => {
    const { id: _id, startDate: _start, createdAt: _created, ...rest } = s.profile!;
    return rest;
  };

  it("a quiz edit on this device keeps the kitchen with the ticks, under the new plan", () => {
    const s = { ...tickAll(person(), [0]), followedBefore: 12 };
    const ate = setEaten(s, START, "breakfast", true);
    const made = applyLocalQuiz(ate, answers(s), START, true);
    if (typeof made === "string") throw new Error(made);
    const next = keepTicks(ate, made, START, { rebuilt: true });
    expect(next.planId).not.toBe(s.planId);
    expect(amounts(next)).toEqual(amounts(ate));
    expect(next.followedBefore).toBe(12);
    expect(ticks(next)).toEqual(ticks(ate));
    expect(rows(next).filter((row) => !row.checked)).toEqual([]);
    const sent = changesSince(toEntries(ate), toEntries(next));
    expect(Object.keys(sent).filter((key) => key.startsWith(`grocery:${next.planId}:`))).toHaveLength(ticks(next).length);
  });

  it("a new quiz and a new 30 days start with no ticks, and food at home still counts", () => {
    const s = tickAll(person(), [0]);
    const fresh = applyLocalQuiz(s, answers(s), START, false);
    if (typeof fresh === "string") throw new Error(fresh);
    expect(keepTicks(s, fresh, START, { rebuilt: true }).groceryChecks).toEqual({});

    const late = tickAll(s, [4], 29);
    const month = applyCycleAdaptation(late, at(31))!;
    expect(month).not.toBeNull();
    const next = keepTicks(late, month, at(31));
    expect(next.groceryChecks).toEqual({});
    expect(amounts(next)).toEqual(amounts(late));
    expect(Object.values(next.stock!).some((food) => food.lists)).toBe(false);
  });
});

describe("in the app", () => {
  let app: ReturnType<typeof useApp>;
  let root: Root | null = null;
  const USER = "11111111-1111-4111-8111-111111111111";
  /** What was sent with each sync, and what another phone changed that the next one brings. */
  let sent: object[] = [];
  let news: object = {};
  function Probe() {
    app = useApp();
    return null;
  }
  async function open(state: AppState, paid: boolean) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(paid ? { ...state, sync: { user: USER, rev: 4, saved: toEntries(state) } } : state));
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      if (path.includes("/api/access")) return Response.json(paid ? { paid: true, user: USER, email: "a@example.com", consented: true, currentConsent: true } : { paid: false, user: null, email: null, consented: false, currentConsent: false });
      if (path.includes("/api/sync")) {
        const { changes } = JSON.parse(String(init?.body)) as { changes: object };
        const entries = { ...news, ...changes };
        sent.push(changes);
        news = {};
        return Response.json({ rev: 5, entries });
      }
      if (path.includes("/api/plan")) return Response.json(buildPersonalizedPlan(state.profile!));
      if (path.includes("/api/library")) return new Response(null, { status: 204 });
      return Response.json({});
    }));
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root!.render(createElement(AppProvider, null, createElement(Probe))));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1_500)));
  }
  const run = async (action: () => unknown) => {
    await act(async () => {
      const done = action();
      await vi.advanceTimersByTimeAsync(1_500);
      await done;
    });
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
    vi.setSystemTime(new Date(`${START}T12:00:00`));
    window.localStorage.clear();
    window.sessionStorage.clear();
    sent = [];
    news = {};
  });
  afterEach(async () => {
    await act(async () => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  for (const paid of [true, false]) {
    it(`"Rebuild week" keeps what was bought (${paid ? "an account" : "no account"})`, async () => {
      const s: AppState = { ...tickAll(person(), [0]), access: paid ? "paid" : "none" };
      await open(s, paid);
      expect(ticks(app.state!)).toEqual(ticks(s));
      await run(() => app.rebuildWeek());
      const next = app.state!;
      expect(amounts(next)).toEqual(amounts(s));
      const was = new Map(rows(s).map((row) => [row.key, row.covers!]));
      for (const row of rows(next)) if (was.has(row.key) && row.covers! <= was.get(row.key)!) expect(row.checked, row.key).toBe(true);
      expect(ticks(next).length).toBeGreaterThan(0);
    });
  }

  it("an approved check-in that raises the calories asks for what is missing", async () => {
    // At their goal: up to the calories that hold it.
    const sample = createStalledDemoState(START);
    const logs = Object.fromEntries(Object.entries(sample.logs).map(([date, log]) => [date, { ...log, weightKg: sample.profile!.goalWeightKg - 0.5 }]));
    const today = sample.plan.find((d) => d.date === START)!.dayNumber;
    const week = Math.floor((today - 1) / 7);
    const s = tickWeek({ ...sample, logs }, week);
    await open(s, false);
    const before = app.state!;
    expect(ticks(before)).toEqual(ticks(s));
    await run(() => app.answerCheckIn(true));
    const next = app.state!;
    expect(targetsOn({ targets: next.targets!, adjustments: next.adjustments }, addDays(START, 1)).calorieTarget).toBeGreaterThan(next.targets!.calorieTarget);
    expect(ticks(next).length).toBeLessThan(ticks(before).length);
    expect(ticks(next).length).toBeGreaterThan(0);
    expect(amounts(next)).toEqual(amounts(before));
    expect(groceryItems(next, week, START).filter((row) => isMoreKey(row.key))).toEqual([]);
  });

  it("a swap and its Undo leave the list as it was", async () => {
    const s = tickAll(person(), [0]);
    await open(s, true);
    const pick = s.plan.slice(0, 7).flatMap((day) => swapGroups(s, day.date, "dinner", START).rest.map((choice) => ({ date: day.date, id: choice.meal.id })))
      .find(({ date, id }) => ticks(keepTicks(s, putMeal(s, date, "dinner", id), START)).length < ticks(s).length)!;
    let undo = () => {};
    await run(() => {
      undo = app.rememberDay(pick.date);
      app.chooseSwapMeal(pick.date, "dinner", pick.id);
    });
    expect(ticks(app.state!).length).toBeLessThan(ticks(s).length);
    await run(() => undo());
    expect(getMeal(app.state!.plan.find((d) => d.date === pick.date)!.meals.find((m) => m.slot === "dinner")!.mealId).id).not.toBe(pick.id);
    expect(ticks(app.state!).sort()).toEqual(ticks(s).sort());
  });

  it("Undo leaves a food ticked while its message was up", async () => {
    const s = person();
    await open(s, true);
    let undo = () => {};
    await run(() => {
      undo = app.rememberDay(START);
      app.chooseSwapMeal(START, "lunch", swapGroups(s, START, "lunch", START).rest[0].meal.id);
    });
    const { key } = rows(app.state!)[0];
    await run(() => app.toggleGrocery(0, key));
    const bought = amounts(app.state!);
    await run(() => undo());
    expect(app.state!.plan[0]).toEqual(s.plan[0]);
    expect(ticks(app.state!)).toEqual([checkKey(0, key)]);
    expect(amounts(app.state!)).toEqual(bought);
  });

  it("brings what another phone ticked when they come back, in one request", async () => {
    const s = person();
    await open(s, true);
    expect(sent).toEqual([{}]);
    const [theirs, mine, later] = rows(s).map((row) => checkKey(0, row.key));
    const comeBack = () => document.dispatchEvent(new Event("visibilitychange"));
    const away = () => act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    news = { [`grocery:${s.planId}:${theirs}`]: true };
    // Seconds after the last sync, with the connection back at the same moment.
    await run(() => {
      comeBack();
      window.dispatchEvent(new Event("online"));
    });
    expect(sent).toEqual([{}, {}]);
    expect(ticks(app.state!)).toEqual([theirs]);
    // Left open, it does not keep asking.
    await away();
    expect(sent).toHaveLength(2);
    // What they tap right after coming back stays.
    news = { [`grocery:${s.planId}:${later}`]: true };
    await run(() => {
      comeBack();
      app.toggleGrocery(0, mine.slice(2));
    });
    expect(ticks(app.state!).sort()).toEqual([theirs, mine, later].sort());
  });
});

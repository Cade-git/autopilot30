import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const engine = vi.hoisted(() => ({ here: false }));
vi.mock("@/components/ui/motion", async (original) => ({ ...(await original<typeof import("@/components/ui/motion")>()), useReducedMotion: () => !engine.here }));

import { LIST_MEMORY_KEY } from "@/lib/config";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { FREEZE_TIP_MS, FREEZE_TIP_REST_MS, FreezeTip, freezeTipFood, freezeTipLeft, freezeTipText } from "@/components/groceries/FreezeTip";
import { GroceryRows, groceryRowLabel, ROW_LEAVE } from "@/components/groceries/GroceryRow";
import {
  readListMemory, rememberScroll, rememberWeek, saveListMemory, scrollToRestore, weekToOpen,
} from "@/components/groceries/listMemory";
import { canUndoTick, doneShoppingPlace, doneShoppingText, listState, noteAfter, showsHideChecked, weekInProgress } from "@/components/groceries/listView";
import { groceryQtyLabel, groceryShareText } from "@/components/groceries/qty";
import { SundayPrepTips } from "@/components/groceries/SundayPrepTips";
import { AdherenceSummary, DAY_MARKS, LEGEND, daySheetRows, legendFor } from "@/components/progress/AdherenceSummary";
import { BatchPill } from "@/components/meals/BatchPill";
import { HydrationSummary, hydrationLine } from "@/components/progress/HydrationSummary";
import { PaceSummary, paceDetail } from "@/components/progress/PaceSummary";
import { movesTowardGoal, planPaceStatus, progressTiles, trendLine } from "@/components/progress/pace";
import { ProgressTiles } from "@/components/progress/ProgressTiles";
import { ResetButton } from "@/components/progress/ResetButton";
import { WaterWeightCard } from "@/components/progress/WaterWeightCard";
import { WeightChart, weightChartSummary } from "@/components/progress/WeightChart";
import { tooltipLines } from "@/components/progress/WeightChartPlot";
import { WorkoutHistory } from "@/components/progress/WorkoutHistory";
import { softSpring } from "@/components/ui/springs";
import { weightSeries } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import { DATES_NOTE } from "@/lib/freshness";
import { buildGroceryList } from "@/lib/groceries";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { dayStatus, missedDays } from "@/lib/progress";
import type { DayStatus } from "@/lib/progress";
import { emptyState } from "@/lib/state";
import type { AppState, DailyLog, GroceryItem } from "@/lib/types";
import { lbToKg } from "@/lib/units";

const START = "2027-01-01";
const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: 165,
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};

function freshPlan(): AppState {
  const built = applyLocalQuiz(emptyState(), ANSWERS, START);
  if (typeof built === "string") throw new Error(`no plan: ${built}`);
  return built;
}

/** A tiny stand-in for sessionStorage. */
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), data };
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

describe("the grocery list remembers its place for the session", () => {
  it("opens the week and the spot it was left on today", () => {
    const store = memoryStore();
    saveListMemory(store, rememberScroll(rememberWeek(null, "2027-01-03", 2), "2027-01-03", 2, 1480.4));
    const memory = readListMemory(store, "2027-01-03");
    expect(memory).toEqual({ today: "2027-01-03", week: 2, scroll: { "2": 1480 } });
    expect(weekToOpen(null, memory, 0)).toBe(2);
    expect(scrollToRestore(null, memory, 2)).toBe(1480);
  });

  it("lets a reminder link pick the week, and starts that week at the top", () => {
    const memory = rememberScroll(rememberWeek(null, "2027-01-03", 2), "2027-01-03", 2, 900);
    expect(weekToOpen(1, memory, 0)).toBe(1);
    expect(scrollToRestore(1, memory, 1)).toBe(0);
  });

  it("forgets yesterday, so a new day opens on the week the app picks", () => {
    const store = memoryStore();
    saveListMemory(store, rememberScroll(rememberWeek(null, "2027-01-03", 4), "2027-01-03", 4, 700));
    expect(readListMemory(store, "2027-01-04")).toBeNull();
    expect(weekToOpen(null, readListMemory(store, "2027-01-04"), 1)).toBe(1);
    expect(rememberWeek(readListMemory(store, "2027-01-03"), "2027-01-04", 0).scroll).toEqual({});
  });

  it("keeps a place per week and drops it when that week is back at the top", () => {
    let memory = rememberScroll(null, "2027-01-03", 0, 2100);
    memory = rememberScroll(memory, "2027-01-03", 1, 640);
    expect(memory).toEqual({ today: "2027-01-03", week: 1, scroll: { "0": 2100, "1": 640 } });
    expect(rememberScroll(memory, "2027-01-03", 1, 0).scroll).toEqual({ "0": 2100 });
    expect(scrollToRestore(null, memory, 3)).toBe(0);
  });

  it.each([
    ["nothing saved", undefined],
    ["not JSON", "{oops"],
    ["a week that does not exist", JSON.stringify({ today: "2027-01-03", week: 9, scroll: {} })],
    ["a week that is not a number", JSON.stringify({ today: "2027-01-03", week: "2", scroll: {} })],
    ["an array", "[]"],
  ])("reads %s as no memory instead of failing", (_, saved) => {
    expect(readListMemory(memoryStore(saved === undefined ? {} : { [LIST_MEMORY_KEY]: saved }), "2027-01-03")).toBeNull();
  });

  it("throws away scroll values it cannot use and survives storage that refuses to work", () => {
    const store = memoryStore({ [LIST_MEMORY_KEY]: JSON.stringify({ today: "2027-01-03", week: 1, scroll: { "1": "far", "7": 300, "0": -4, "2": 512.6 } }) });
    expect(readListMemory(store, "2027-01-03")?.scroll).toEqual({ "2": 513 });
    const broken = { getItem: () => { throw new Error("private mode"); }, setItem: () => { throw new Error("full"); } };
    expect(readListMemory(broken, "2027-01-03")).toBeNull();
    expect(() => saveListMemory(broken, rememberWeek(null, "2027-01-03", 0))).not.toThrow();
    expect(readListMemory(null, "2027-01-03")).toBeNull();
  });
});

describe("grocery amounts and labels", () => {
  it("says milk the way a shelf does, for one and for many", () => {
    expect(groceryQtyLabel({ qty: 1, unit: "half gallon", name: "2% milk" })).toBe("½ gallon");
    expect(groceryQtyLabel({ qty: 2, unit: "half gallon", name: "2% milk" })).toBe("1 gallon");
    expect(groceryQtyLabel({ qty: 3, unit: "half gallon", name: "2% milk" })).toBe("1½ gallons");
  });

  it("leaves every other amount as the list already wrote it", () => {
    expect(groceryQtyLabel({ qty: 1.5, unit: "lb", name: "Chicken breasts, boneless" })).toBe("1½ lb");
    expect(groceryQtyLabel({ qty: 2, unit: "count", name: "Onions" })).toBe("2 onions");
    expect(groceryQtyLabel({ qty: 1, unit: "pack of 6", name: "English muffins" })).toBe("1 pack of 6");
    expect(groceryQtyLabel({ qty: 1, unit: "to taste", name: "Salt" })).toBe("to taste");
  });

  it("shares the list as plain lines, aisle by aisle, without empty aisles or long dashes", () => {
    const shared = groceryShareText([
      { label: "Meat & Deli", items: [{ qty: 12, unit: "oz", name: "Bacon" }] },
      { label: "Produce", items: [] },
      { label: "Dairy & Eggs", items: [{ qty: 1, unit: "half gallon", name: "2% milk" }, { qty: 1, unit: "dozen", name: "Large eggs" }] },
      { label: "Pantry staples", items: [] },
    ]);
    expect(shared).toBe("Meat & Deli\n- Bacon: 12 oz\n\nDairy & Eggs\n- 2% milk: ½ gallon\n- Large eggs: 1 dozen");
    expect(shared).not.toMatch(/[\u2013\u2014]/);
    expect(groceryShareText([{ label: "Produce", items: [] }])).toBe("");
  });

  it("gives the second line for a food its own name for a screen reader", () => {
    expect(groceryRowLabel({ key: "chicken-breast", name: "Chicken breasts, boneless" })).toBe("Chicken breasts, boneless");
    expect(groceryRowLabel({ key: "chicken-breast+more", name: "Chicken breasts, boneless" })).toBe("Chicken breasts, boneless, more to buy");
  });

  it("keeps the count noun on food bought by the piece: an amount is never a bare number", () => {
    expect(groceryQtyLabel({ qty: 1, unit: "count", name: "Bananas" })).toBe("1 banana");
    expect(groceryQtyLabel({ qty: 2, unit: "count", name: "Green bell peppers" })).toBe("2 peppers");
    expect(groceryQtyLabel({ qty: 7, unit: "count", name: "Pre-cooked chicken sausage links" })).toBe("7 links");
  });
});

describe("a grocery row as it is drawn", () => {
  const state = freshPlan();
  const list = buildGroceryList(state.plan, 0, {}, () => state.targets!);
  const first = list[0];
  const more: GroceryItem = { ...list[1], key: `${list[1].key}+more` };
  const html = renderToStaticMarkup(createElement(GroceryRows, { items: [first, more], onToggle: () => {} }));

  it("is one tick box per food, named for a screen reader and described by its amount", () => {
    const boxes = [...html.matchAll(/<button[^>]*role="checkbox"[^>]*>/g)].map((m) => m[0]);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toContain('aria-checked="false"');
    expect(boxes[0]).toContain(`aria-label="${first.name.replace(/&/g, "&amp;")}"`);
    const describedBy = /aria-describedby="([^"]+)"/.exec(boxes[0])![1];
    // The size of a package sits on a line of its own, and is read out with the amount.
    const spoken = new RegExp(`<span id="${describedBy}"[^>]*>(.*?)</span></button>`).exec(html)![1].replace(/<[^>]+>/g, "");
    expect(spoken).toBe(groceryQtyLabel(first).replace(/[()]/g, ""));
  });

  it("says in words which row is the extra to buy, so two rows for one food never look the same", () => {
    expect(text(html).match(/More to buy/g)).toHaveLength(1);
    expect(html).toContain(`aria-label="${more.name.replace(/&/g, "&amp;")}, more to buy"`);
  });

  it("gives every row a second control for the meals that use it", () => {
    expect(html.match(/aria-label="Meals using /g)).toHaveLength(2);
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
  });
});

describe("what the grocery screen shows", () => {
  it("tells a week that is over from a list that is not written yet", () => {
    expect(listState({ total: 0, checked: 0, hideChecked: false, week: 0, currentDay: 11 })).toBe("past");
    expect(listState({ total: 0, checked: 0, hideChecked: false, week: 1, currentDay: 11 })).toBe("empty");
    expect(listState({ total: 0, checked: 0, hideChecked: false, week: 3, currentDay: 11 })).toBe("empty");
    expect(listState({ total: 9, checked: 9, hideChecked: false, week: 0, currentDay: 11 })).toBe("all-checked");
    expect(listState({ total: 9, checked: 9, hideChecked: true, week: 0, currentDay: 11 })).toBe("all-hidden");
    expect(listState({ total: 9, checked: 3, hideChecked: true, week: 0, currentDay: 11 })).toBe("list");
  });

  it("sends a finished week on to the week in progress, and nowhere once the 30 days are over", () => {
    expect(weekInProgress(1)).toBe(0);
    expect(weekInProgress(11)).toBe(1);
    expect(weekInProgress(30)).toBe(4);
    expect(weekInProgress(36)).toBeNull();
    expect(weekInProgress(0)).toBe(0);
  });

  it("offers Done shopping at the end of the list, and as the card's main button once everything is ticked", () => {
    expect(doneShoppingPlace("list", 0)).toBeNull();
    expect(doneShoppingPlace("list", 3)).toBe("foot");
    expect(doneShoppingPlace("all-checked", 58)).toBe("card");
    expect(doneShoppingPlace("all-hidden", 58)).toBe("foot");
  });

  it("confirms Done shopping in the sentence people already know", () => {
    expect(doneShoppingText(1)).toBe("All set. 1 item is in your kitchen.");
    expect(doneShoppingText(7)).toBe("All set. 7 items are in your kitchen.");
  });

  it("keeps Undo for the last tick until that food is unticked or another week is opened", () => {
    const items = [{ key: "bacon", checked: true }, { key: "eggs", checked: false }];
    expect(canUndoTick({ week: 0, key: "bacon" }, 0, items)).toBe(true);
    expect(canUndoTick({ week: 0, key: "eggs" }, 0, items)).toBe(false);
    expect(canUndoTick({ week: 0, key: "bacon" }, 1, items)).toBe(false);
    expect(canUndoTick({ week: 0, key: "gone" }, 0, items)).toBe(false);
    expect(canUndoTick(null, 0, items)).toBe(false);
    // A "more to buy" row has no tick of its own, so tapping it again would buy it twice: it is not undone this way.
    expect(canUndoTick({ week: 0, key: "bacon+more" }, 0, [{ key: "bacon+more", checked: true }])).toBe(false);
  });

  it("puts Hide checked beside the count as soon as something is ticked, and steps aside for the card that has its own way back", () => {
    expect(showsHideChecked("list", 0, false)).toBe(false);
    expect(showsHideChecked("list", 1, false)).toBe(true);
    expect(showsHideChecked("list", 0, true)).toBe(true);
    expect(showsHideChecked("all-checked", 58, false)).toBe(true);
    expect(showsHideChecked("all-hidden", 58, true)).toBe(false);
    expect(showsHideChecked("past", 0, false)).toBe(false);
  });
});

describe("the freezer tip", () => {
  const NAME = "Chicken breasts, boneless";
  const draw = (some: boolean, frozen = false) => renderToStaticMarkup(createElement(FreezeTip, { tip: { key: "chicken breast", name: NAME, some, raised: 0, until: 0, row: "chicken breast", frozen }, onFroze: () => {}, onDismiss: () => {} }));

  it("names the food it is about, with the food-date note word for word", () => {
    expect(freezeTipText(NAME, true)).toBe("Freeze the chicken breasts you won't cook in 2 days. We'll remind you to thaw the day before.");
    expect(freezeTipText("Raw peeled shrimp", false)).toBe("Freeze the raw peeled shrimp. We'll remind you to thaw the day before.");
    expect(DATES_NOTE).toBe("Dates are estimates. When in doubt, throw it out.");
    for (const some of [true, false]) {
      const words = text(draw(some));
      expect(words).toContain(`${freezeTipText(NAME, some)} ${DATES_NOTE}`);
      expect(words).not.toMatch(/[\u2013\u2014]|safe to eat|expire|spoil/i);
    }
  });

  it("opens on the spring the rows close on, so the rows below never go too far and slide back", () => {
    let drawn: ReturnType<typeof FreezeTip> | undefined;
    const Probe = () => (drawn = FreezeTip({ tip: { key: "x", name: NAME, some: false, raised: 0, until: 0, row: "x" }, onFroze: () => {}, onDismiss: () => {} }));
    engine.here = true;
    renderToStaticMarkup(createElement(Probe));
    engine.here = false;
    expect(drawn!.props.animate.transition).toEqual({ ...softSpring, delay: ROW_LEAVE.delay + ROW_LEAVE.duration });
    // A tap on a row that is leaving is lost, so it is gone soon.
    expect(ROW_LEAVE.delay + ROW_LEAVE.duration).toBeLessThanOrEqual(0.16);
  });

  it("keeps its buttons on the right, away from where the next row's box had been", () => {
    for (const frozen of [false, true]) expect(/<(?:div|p) class="([^"]*)"[^>]*>(?=<button|<svg)/.exec(draw(true, frozen))![1]).toContain("justify-end");
  });

  it("calls a food by its short name, in the middle of a sentence", () => {
    expect(freezeTipFood("Chicken thighs, boneless")).toBe("chicken thighs");
    expect(freezeTipFood("Lean ground beef (93/7)")).toBe("lean ground beef");
    // A place or a brand in capitals is written the same everywhere.
    expect(freezeTipFood("Canadian bacon")).toBe("Canadian bacon");
    expect(freezeTipFood("BBQ ribs")).toBe("BBQ ribs");
    expect(freezeTipFood("(leftover)")).toBe("(leftover)");
  });

  it("says Frozen where the button was once the food is marked, with nothing left to tap", () => {
    const html = draw(true, true);
    expect(text(html)).toBe(`${freezeTipText(NAME, true)} ${DATES_NOTE} Frozen`);
    expect(html).toContain('role="status"');
    expect(html).not.toContain("<button");
    expect(text(draw(true))).not.toContain("Frozen");
  });

  it("keeps its one action, can be put away, and is announced", () => {
    const html = draw(true);
    expect(html).toContain('role="status"');
    const buttons = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => /aria-label="([^"]+)"/.exec(m[0])?.[1] ?? text(m[1]));
    expect(buttons).toEqual(["I froze it", "Dismiss tip"]);
  });

  it("is a line of the list, not something floating over it", () => {
    const html = draw(true);
    expect(html.startsWith("<li")).toBe(true);
    expect(html).not.toMatch(/fixed|absolute|toast-lane|float-surface/);
  });

  it("writes the food-date note as part of the tip: the same paragraph, with nothing making it quieter", () => {
    for (const some of [true, false]) {
      const paragraph = /<p[^>]*>(.*?)<\/p>/.exec(draw(some))![1];
      // One run of words in one paragraph: no element of its own that could carry a lighter weight, size or colour.
      expect(paragraph.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'")).toBe(`${freezeTipText(NAME, some)} ${DATES_NOTE}`);
    }
  });

  it("takes the place of the row that was ticked", () => {
    const rows = [{ key: "bacon", checked: false }, { key: "chicken", checked: true }, { key: "cod", checked: false }, { key: "beef", checked: true }, { key: "shrimp", checked: false }];
    // After the nearest row above that is still to buy, skipping rows already ticked.
    expect(noteAfter("chicken", rows)).toBe("bacon");
    expect(noteAfter("beef", rows)).toBe("cod");
    // First in its aisle when nothing above it is left.
    expect(noteAfter("chicken", [{ key: "bacon", checked: true }, { key: "chicken", checked: true }, { key: "cod", checked: false }])).toBeNull();
    // Another aisle's row is not this aisle's business.
    expect(noteAfter("milk", rows)).toBeUndefined();
  });

  it("is drawn between the rows, in that place, and first when it has no row above it", () => {
    const state = freshPlan();
    const [a, b, c] = buildGroceryList(state.plan, 0, {}, () => state.targets!);
    const tip = createElement(FreezeTip, { key: "tip", tip: { key: "x", name: b.name, some: false, raised: 0, until: 0, row: b.key }, onFroze: () => {}, onDismiss: () => {} });
    const order = (after: string | null) => {
      const html = renderToStaticMarkup(createElement(GroceryRows, { items: [a, c], onToggle: () => {}, note: { after, node: tip } }));
      return [...html.matchAll(/<li/g)].map((m) => (html.slice(m.index).startsWith("<li") && /^<li[^>]*>\s*<div role="status"/.test(html.slice(m.index)) ? "tip" : "row"));
    };
    expect(order(a.key)).toEqual(["row", "tip", "row"]);
    expect(order(null)).toEqual(["tip", "row", "row"]);
    // Without a tip the list is just its rows.
    expect(renderToStaticMarkup(createElement(GroceryRows, { items: [a, c], onToggle: () => {} })).match(/<li/g)).toHaveLength(2);
  });

  it("stays as long as it always did when nobody touches it, and closes at once when its time has passed", () => {
    expect(FREEZE_TIP_MS).toBe(14_000);
    expect(freezeTipLeft({ until: 10_000 }, 0, 4_000)).toBe(6_000);
    expect(freezeTipLeft({ until: 10_000 }, 0, 25_000)).toBe(0);
  });

  it("does not close in the middle of a tap or a scroll: the list has to have been still for a moment", () => {
    // Its time is up, but the list was touched 400 ms ago.
    expect(freezeTipLeft({ until: 10_000 }, 9_700, 10_100)).toBe(FREEZE_TIP_REST_MS - 400);
    expect(freezeTipLeft({ until: 10_000 }, 8_000, 10_000)).toBe(0);
    // A touch early on takes nothing off its time.
    expect(freezeTipLeft({ until: 10_000 }, 1_000, 2_000)).toBe(8_000);
  });
});

describe("the top Progress card", () => {
  it("says what to do on Day 1, counts finished days after that, and never prints a row of zeros", () => {
    expect(paceDetail(true, 0)).toBe("Tick off your meals and steps");
    expect(paceDetail(false, 0)).toBeNull();
    expect(paceDetail(false, 1)).toBe("1 day complete");
    expect(paceDetail(false, 4)).toBe("4 days complete");
  });

  it("never counts today as missed: after every day so far is done, a new morning is still On pace", () => {
    const state = freshPlan();
    for (const daysDone of [1, 2, 7]) {
      const today = addDays(START, daysDone);
      const plan = state.plan.map((day) => (day.date < today ? { ...day, meals: day.meals.map((meal) => ({ ...meal, eaten: true })) } : day));
      const logs = Object.fromEntries(plan.slice(0, daysDone).map((day) => [day.date, { date: day.date, stepsDone: true }]));
      const words = text(renderToStaticMarkup(createElement(PaceSummary, { plan, logs, startDate: START, today, units: "imperial" })));
      expect(words).toMatch(new RegExp(`^On pace Day ${daysDone + 1} of 30 ${daysDone} days? complete This tracks`));
      expect(words).not.toMatch(/%|adherence/);
    }
  });

  it("opens Day 1 with no button, no weigh-in request and the results note word for word", () => {
    const state = freshPlan();
    const html = renderToStaticMarkup(createElement(PaceSummary, { plan: state.plan, logs: state.logs, startDate: START, today: START, units: "imperial" }));
    const words = text(html);
    expect(words).toContain("Fresh start");
    expect(words).toContain("Day 1 of 30");
    expect(words).toContain("Tick off your meals and steps");
    // The day is said once, in the big line.
    expect(words.match(/Day 1/g)).toHaveLength(1);
    expect(words).toContain("This tracks the plan you logged. Daily weight moves around, and results vary.");
    expect(html).not.toMatch(/<a |<button/);
    expect(words).not.toMatch(/weigh[- ]?in/i);
    expect(words).not.toMatch(/0% adherence|0 days complete/);
  });

  it("agrees with the reset: once every earlier day is forgiven the status is Fresh start, not Catching up", () => {
    const state = freshPlan();
    const today = addDays(START, 5);
    expect(planPaceStatus(state.plan, state.logs, today)).toBe("Catching up");
    const logs: Record<string, DailyLog> = { ...state.logs };
    for (const day of missedDays(state.plan, state.logs, today)) logs[day.date] = { ...logs[day.date], date: day.date, forgiven: true };
    expect(missedDays(state.plan, logs, today)).toHaveLength(0);
    expect(planPaceStatus(state.plan, logs, today)).toBe("Fresh start");
    const words = text(renderToStaticMarkup(createElement(PaceSummary, { plan: state.plan, logs, startDate: START, today, units: "imperial" })));
    expect(words).toContain("Fresh start");
    expect(words).toContain("Day 6 of 30");
    expect(words).not.toMatch(/Catching up|adherence/);
  });

  it("goes back to the ordinary status the day after a reset if that day is missed too", () => {
    const state = freshPlan();
    const logs: Record<string, DailyLog> = { ...state.logs };
    for (const day of missedDays(state.plan, state.logs, addDays(START, 5))) logs[day.date] = { ...logs[day.date], date: day.date, forgiven: true };
    expect(planPaceStatus(state.plan, logs, addDays(START, 6))).not.toBe("Fresh start");
  });
});

describe("the number tiles", () => {
  const base = { units: "imperial" as const, startKg: lbToKg(135), goalKg: lbToKg(122) };

  it("shows nothing on a brand-new Day 1: no dashes and no zero", () => {
    expect(progressTiles({ ...base, averagesKg: [], weighIns: 0, followed: 0, fresh: true })).toEqual([]);
  });

  it("shows the average after one weigh-in but no change yet", () => {
    const tiles = progressTiles({ ...base, averagesKg: [lbToKg(135)], weighIns: 1, followed: 0, fresh: true });
    expect(tiles.map((t) => t.label)).toEqual(["7-day average"]);
    expect(tiles[0].value).toBe("135.0 lb");
  });

  it("does not call one weigh-in carried over several days a change of 0.0", () => {
    const tiles = progressTiles({ ...base, averagesKg: [lbToKg(135), lbToKg(135), lbToKg(135)], weighIns: 1, followed: 0, fresh: false });
    expect(tiles.map((t) => t.label)).toEqual(["7-day average", "Days followed"]);
  });

  it("keeps Days followed, drops the adherence percentage, and never shows more than three", () => {
    const tiles = progressTiles({ ...base, averagesKg: [lbToKg(135), lbToKg(134.5)], weighIns: 6, followed: 3, fresh: false });
    expect(tiles.map((t) => t.label)).toEqual(["7-day average", "Since start", "Days followed"]);
    expect(tiles.map((t) => t.value)).toEqual(["134.5 lb", "−0.5 lb", "3"]);
    expect(tiles.some((t) => /adherence/i.test(t.label))).toBe(false);
  });

  it("keeps days followed from an earlier month on a new Day 1", () => {
    expect(progressTiles({ ...base, averagesKg: [], weighIns: 0, followed: 12, fresh: true })).toEqual([{ label: "Days followed", value: "12" }]);
  });

  it("draws one, two or three numbers the same way on a phone: rows of one card, each a label and its number", () => {
    const tiles = [{ label: "7-day average", value: "134.5 lb" }, { label: "Since start", value: "−0.5 lb", good: true }, { label: "Days followed", value: "3" }];
    for (const n of [1, 2, 3]) {
      const html = renderToStaticMarkup(createElement(ProgressTiles, { tiles: tiles.slice(0, n) }));
      const list = /<dl[^>]*>(.*?)<\/dl>/.exec(html)![1];
      const rows = [...list.matchAll(/<dt[^>]*>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/g)].map((m) => [m[1], m[2]]);
      expect(rows).toEqual(tiles.slice(0, n).map((t) => [t.label, t.value]));
      // Every row is built from the same classes: no row is laid out differently from the one above it.
      expect(new Set([...list.matchAll(/<div class="([^"]*)"/g)].map((m) => m[1])).size).toBe(1);
    }
    expect(renderToStaticMarkup(createElement(ProgressTiles, { tiles: [] }))).toBe("");
  });

  it("colours a change only when it moves toward the person's own goal", () => {
    const losing = { ...base, weighIns: 4, followed: 1, fresh: false };
    expect(progressTiles({ ...losing, averagesKg: [lbToKg(135), lbToKg(134)] })[1].good).toBe(true);
    expect(progressTiles({ ...losing, averagesKg: [lbToKg(135), lbToKg(136)] })[1].good).toBe(false);
    const gaining = { ...losing, startKg: lbToKg(150), goalKg: lbToKg(165) };
    expect(progressTiles({ ...gaining, averagesKg: [lbToKg(150), lbToKg(151)] })[1].good).toBe(true);
    expect(progressTiles({ ...gaining, averagesKg: [lbToKg(150), lbToKg(149)] })[1].good).toBe(false);
    expect(movesTowardGoal(0, 60, 55)).toBe(false);
    expect(movesTowardGoal(-0.01, 60, 55)).toBe(false);
    expect(movesTowardGoal(-1, 60, 60)).toBe(false);
  });
});

describe("the weight chart", () => {
  const logsWith = (weights: (number | null)[]): Record<string, DailyLog> =>
    Object.fromEntries(weights.flatMap((lb, i) => (lb === null ? [] : [[addDays(START, i), { date: addDays(START, i), weightKg: lbToKg(lb) } as DailyLog]])));

  it("describes itself in one sentence built only from what was logged", () => {
    const logs = logsWith([135, 134.2, null, 134.8, 134, 133.6]);
    const summary = weightChartSummary(weightSeries(logs, START, addDays(START, 5)), "imperial");
    expect(summary).toMatch(/^Weight chart\. 5 weigh-ins from Jan 1 to Jan 6\. Latest weigh-in 133\.6 lb on Jan 6\. 7-day average \d+\.\d lb\.$/);
    expect(summary).not.toMatch(/goal|will|lose|by /i);
  });

  it("describes a single weigh-in without inventing a range or a trend", () => {
    const summary = weightChartSummary(weightSeries(logsWith([135]), START, addDays(START, 2)), "metric");
    expect(summary).toBe("Weight chart. 1 weigh-in. Latest weigh-in 61.2 kg on Jan 1.");
    expect(weightChartSummary(weightSeries({}, START, START), "imperial")).toBe("No weigh-ins yet.");
  });

  it("invites a first weigh-in with one link, the existing words and nothing about results", () => {
    const html = renderToStaticMarkup(createElement(WeightChart, { points: weightSeries({}, START, START), goalKg: lbToKg(155), units: "imperial" }));
    const words = text(html);
    expect(words).toContain("Your trend starts with a weigh-in");
    expect(words).toContain("Log this morning’s weight on Today. After a few mornings, the 7-day line appears here.");
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/today#weigh-in"');
    expect(words).not.toMatch(/155|goal|lose|guarantee/i);
  });

  it("gives the drawn chart a text alternative and has its place before it is drawn", () => {
    const points = weightSeries(logsWith([135, 134.2, 134.8]), START, addDays(START, 2));
    const html = renderToStaticMarkup(createElement(WeightChart, { points, goalKg: lbToKg(155), units: "imperial" }));
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${weightChartSummary(points, "imperial")}"`);
    expect(html).toMatch(/<div class="h-56" role="img"/);
    expect(html).not.toContain("connection");
  });

  it("draws one weigh-in as the one dot its key shows: no average yet, and a shorter plot", () => {
    const points = weightSeries(logsWith([135]), START, START);
    const html = renderToStaticMarkup(createElement(WeightChart, { points, goalKg: lbToKg(155), units: "imperial" }));
    const words = text(html);
    expect(words).toContain("Your trend starts here");
    expect(words).toContain("Add tomorrow's weigh-in to see the line.");
    expect(words).toContain("Daily weigh-in");
    expect(words).not.toContain("7-day average");
    const plot = (markup: string) => /<div class="(h-\d+)" role="img"/.exec(markup)![1];
    const several = renderToStaticMarkup(createElement(WeightChart, { points: weightSeries(logsWith([135, 134.2]), START, addDays(START, 1)), goalKg: lbToKg(155), units: "imperial" }));
    expect(Number(plot(html).slice(2))).toBeLessThan(Number(plot(several).slice(2)));
    expect(text(several)).toContain("7-day average");
  });
});

describe("the chart's tooltip", () => {
  it("says each number with its unit, and leaves out a number that is not there", () => {
    expect(tooltipLines({ weight: 134.8, avg: 134.94 }, "lb")).toEqual(["Weigh-in 134.8 lb", "7-day average 134.9 lb"]);
    expect(tooltipLines({ weight: 61, avg: null }, "kg")).toEqual(["Weigh-in 61.0 kg"]);
    expect(tooltipLines({ weight: null, avg: 61.25 }, "kg")).toEqual(["7-day average 61.3 kg"]);
    expect(tooltipLines({ weight: null, avg: null }, "lb")).toEqual([]);
  });
});

describe("the day sheet", () => {
  const state = freshPlan();
  const today = addDays(START, 5);
  const targets = state.targets!;

  it("shows what is planned for a day that has not come, not a count of nothing done", () => {
    const ahead = state.plan[11];
    const rows = daySheetRows(ahead, undefined, targets, "imperial", today);
    expect(rows.map((r) => r.label)).toEqual(["Meals", "Steps", "Morning Weigh-In"]);
    expect(rows[0].detail).toBe(`${ahead.meals.length} planned`);
    expect(rows[1].detail).toBe(`${targets.stepTarget.toLocaleString("en-US")} target`);
    expect(rows.every((r) => r.mark === "open")).toBe(true);
    expect(rows.map((r) => r.detail).join(" ")).not.toMatch(/\b0\b/);
  });

  it("marks a row that was started but not finished differently from one not started", () => {
    const day = { ...state.plan[2], meals: state.plan[2].meals.map((meal, i) => (i === 0 ? { ...meal, eaten: true } : meal)) };
    const log: DailyLog = { date: day.date, stepsDone: false, weightKg: lbToKg(135.6) };
    const rows = daySheetRows(day, log, targets, "imperial", today);
    expect(rows.map((r) => r.mark)).toEqual(["part", "open", "done"]);
    expect(rows[0].detail).toBe(`1 of ${day.meals.length} eaten`);
    const walked = daySheetRows(day, { ...log, steps: 3000 }, targets, "imperial", today);
    expect(walked[1].mark).toBe("part");
  });

  it("leaves today and past days as they were written", () => {
    const rows = daySheetRows(state.plan[5], undefined, targets, "imperial", today);
    expect(rows[0].detail).toBe(`0 of ${state.plan[5].meals.length} eaten`);
  });
});

describe("the water weight card", () => {
  it("names no unit, so it is right in pounds and in kilograms", () => {
    const words = text(renderToStaticMarkup(createElement(WaterWeightCard)));
    expect(words).toBe("Scale jumped a little overnight? That's water/sodium, not fat. Trust the 7-day line.");
  });
});

describe("the hydration and workout cards", () => {
  it("leaves a workout count of nothing out, and writes each date the way the rest of Progress does", () => {
    const today = "2027-01-20";
    const card = (...dates: string[]) => text(renderToStaticMarkup(createElement(WorkoutHistory, {
      logs: dates.map((date) => ({ id: date, date, mode: "home" as const, title: "Push day", durationSec: 600, completedSets: 3, estKcal: 50 })),
      today,
    })));
    expect(card("2027-01-02")).toMatch(/^Workouts Bonus workouts are always optional\. Push day Jan 2 · At-Home/);
    expect(card("2027-01-17")).toMatch(/^Workouts 1 this week Push day Jan 17 · /);
    expect(card("2027-01-20", "2027-01-19")).toMatch(/^Workouts 2 this week · 2 days in a row /);
  });

  it("leaves a count of nothing out of the week's line", () => {
    expect(hydrationLine({ daysMet: 0, streak: 0, averageOz: 16 }, "oz")).toBe("avg 16 oz");
    expect(hydrationLine({ daysMet: 3, streak: 0, averageOz: 60 }, "oz")).toBe("3 of 7 days at target · avg 60 oz");
    expect(hydrationLine({ daysMet: 3, streak: 2, averageOz: 60 }, "oz")).toBe("3 of 7 days at target · 2 in a row · avg 60 oz");
    expect(hydrationLine({ daysMet: 0, streak: 0, averageOz: 0 }, "oz")).toBeNull();
  });

  it("heads each bar with its weekday and tells a screen reader the day and the amount", () => {
    const today = "2027-01-05";
    const logs: Record<string, DailyLog> = { "2027-01-02": { date: "2027-01-02", stepsDone: false, waterOz: 16 } };
    const html = renderToStaticMarkup(createElement(HydrationSummary, { logs, today, targetOz: 64, unit: "oz" }));
    const letters = [...html.matchAll(/<p[^>]*aria-hidden="true"[^>]*>([A-Z])<\/p>/g)].map((m) => m[1]);
    expect(letters).toEqual(["W", "T", "F", "S", "S", "M", "T"]);
    expect(text(html)).toContain("Saturday: 16 oz");
    expect(text(html)).toContain("Tuesday: 0 oz");
    expect(text(html)).toContain("avg 16 oz");
    expect(text(html)).not.toMatch(/0 of 7|0 in a row/);
  });

  it("opens both cards without the words Fresh start, which belong to the top card and the grid", () => {
    const water = text(renderToStaticMarkup(createElement(HydrationSummary, { logs: {}, today: START, targetOz: 64, unit: "oz" })));
    expect(water).toBe("Hydration Log a glass whenever you want. There is no catch-up. Log water on Today");
    const workouts = text(renderToStaticMarkup(createElement(WorkoutHistory, { logs: [], today: START })));
    expect(workouts).toBe("Workouts Bonus workouts are always optional. Open today’s bonus workout");
  });
});

describe("the short notes", () => {
  it("do not leave one word alone on their last line", () => {
    const water = renderToStaticMarkup(createElement(HydrationSummary, { logs: {}, today: START, targetOz: 64, unit: "oz" }));
    expect(water).toMatch(/<p class="[^"]*text-pretty[^"]*">Log a glass/);
    expect(renderToStaticMarkup(createElement(WaterWeightCard))).toMatch(/<p class="[^"]*text-pretty[^"]*"><strong[^>]*>Scale jumped/);
    expect(renderToStaticMarkup(createElement(BatchPill, { role: "cook" }))).toMatch(/class="[^"]*min-\[360px\]:text-pretty[^"]*">Refrigerate/);
    expect(readFileSync("components/meals/SwapMealSheet.tsx", "utf8")).toMatch(/text-pretty[^>]*>\s*Replacing/);
  });
});

describe("card titles on Groceries and Progress", () => {
  it("are all drawn the same way", () => {
    const state = freshPlan();
    const list = buildGroceryList(state.plan, 0, {}, () => state.targets!);
    const drawn = [
      createElement(AisleGroup, { label: "Meat & Deli", items: list.slice(0, 2), onToggle: () => {} }),
      createElement(AisleGroup, { label: "Got it", items: list.slice(0, 2), onToggle: () => {}, collapsible: true }),
      createElement(SundayPrepTips, { tips: ["Cook the rice."] }),
      createElement(WeightChart, { points: weightSeries({}, START, START), goalKg: lbToKg(155), units: "imperial" as const }),
      createElement(WeightChart, { points: weightSeries({ [START]: { date: START, stepsDone: false, weightKg: lbToKg(135) } }, START, START), goalKg: lbToKg(155), units: "imperial" as const }),
      createElement(HydrationSummary, { logs: {}, today: START, targetOz: 64, unit: "oz" as const }),
      createElement(WorkoutHistory, { logs: [], today: START }),
      createElement(AdherenceSummary, { plan: state.plan, logs: state.logs, today: START, targetsOn: () => state.targets!, units: "imperial" as const }),
    ].map((element) => renderToStaticMarkup(element)).join("");
    const titles = [...drawn.matchAll(/<h2 class="([^"]*)"/g)].map((m) => m[1].split(" ").filter((cls) => /^(?:card-title|font-(?:sans|serif)|text-)/.test(cls) && !/^text-(?:balance|left|center)$/.test(cls)).filter((cls) => !cls.startsWith("[@media")).join(" "));
    expect(titles).toHaveLength(8);
    expect(new Set(titles)).toEqual(new Set(["card-title"]));
  });
});

describe("a long grocery list", () => {
  it("leaves an aisle that is off screen undrawn, and keeps about its height free", () => {
    const list = buildGroceryList(freshPlan().plan, 0, {}, () => freshPlan().targets!).slice(0, 5);
    const card = (props: object) => /<div class="([^"]*)" style="([^"]*)"/.exec(renderToStaticMarkup(createElement(AisleGroup, { label: "Produce", items: list, onToggle: () => {}, ...props })))!;
    expect(card({})[1]).toContain("aisle-card");
    expect(card({})[2]).toBe("contain-intrinsic-size:auto 309px");
    expect(card({ collapsible: true })[2]).toBe("contain-intrinsic-size:auto 44px");
    expect(readFileSync("app/globals.css", "utf8")).toMatch(/\.aisle-card \{ content-visibility: auto; \}/);
  });
});

describe("the 30-day grid", () => {
  const STATUSES: DayStatus[] = ["complete", "partial", "missed", "forgiven", "today", "future"];

  it("gives every kind of day its own label and its own shape, not only its own colour", () => {
    expect(new Set(STATUSES.map((s) => DAY_MARKS[s].label)).size).toBe(6);
    // What is left of each mark once every colour is taken away must still be different.
    const shape = (s: DayStatus) => [DAY_MARKS[s].className, DAY_MARKS[s].ring ?? "", DAY_MARKS[s].check ? "check" : ""].join(" ")
      .replace(/rgb\(var\(--[a-z-]+\)\)/g, "c")
      .split(/\s+/)
      .filter((cls) => cls && !/^(?:before:)?(?:bg|text|border|outline)-(?:action|streak|streak-dark|ink|muted|surface|inset|white|line)$/.test(cls))
      .sort()
      .join(" ");
    expect(new Set(STATUSES.map(shape)).size).toBe(6);
    expect([...LEGEND].sort()).toEqual([...STATUSES].sort());
  });

  it("names each day for a screen reader, marks a finished day with a check, and explains every mark", () => {
    const state = freshPlan();
    const today = addDays(START, 3);
    const logs: Record<string, DailyLog> = { ...state.logs, [START]: { ...state.logs[START], date: START, forgiven: true } };
    const plan = state.plan.map((day) => (day.dayNumber === 2 ? { ...day, meals: day.meals.map((meal, i) => (i === 0 ? { ...meal, eaten: true } : meal)) } : day));
    const html = renderToStaticMarkup(createElement(AdherenceSummary, { plan, logs, today, targetsOn: () => state.targets!, units: "imperial" }));
    const names = [...html.matchAll(/<button[^>]*aria-label="(Day \d+: [^"]+)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(30);
    expect(names.slice(0, 5)).toEqual(["Day 1: Fresh start", "Day 2: Partial", "Day 3: Missed", "Day 4: Today", "Day 5: Coming up"]);
    expect(names.map((n) => n.split(": ")[1])).toEqual(plan.map((d) => DAY_MARKS[dayStatus(d, logs[d.date], today)].label));
    const legend = /<ul[^>]*aria-label="What the marks mean"[^>]*>(.*?)<\/ul>/.exec(html)![1];
    // The key explains the marks on this grid. No day here is complete, so Complete is not in it, and no check is drawn.
    expect(text(legend)).toBe("Partial Missed Fresh start Today Coming up");
    expect(html.match(/<svg/g)).toBeNull();
  });

  it("keeps the ring and the name of today once something is ticked", () => {
    const state = freshPlan();
    const today = addDays(START, 1);
    const grid = (eaten: number, stepsDone: boolean) => {
      const plan = state.plan.map((day) => (day.date === today ? { ...day, meals: day.meals.map((meal, i) => ({ ...meal, eaten: i < eaten })) } : day));
      const html = renderToStaticMarkup(createElement(AdherenceSummary, { plan, logs: { [today]: { date: today, stepsDone } }, today, targetsOn: () => state.targets!, units: "imperial" }));
      return [...html.matchAll(/<button[^>]*aria-label="(Day \d+: [^"]+)".*?<\/button>/g)].filter((m) => m[0].includes("outline-offset-2")).map((m) => m[1]);
    };
    expect(grid(0, false)).toEqual(["Day 2: Today"]);
    expect(grid(1, false)).toEqual(["Day 2: Partial, today"]);
    expect(grid(9, true)).toEqual(["Day 2: Complete, today"]);
  });

  it("explains only the marks that are on the grid, and always Today and Coming up", () => {
    expect(legendFor(["today", "future", "future"])).toEqual(["today", "future"]);
    expect(legendFor(["missed", "complete", "today", "future"])).toEqual(["complete", "missed", "today", "future"]);
    // After the 30 days nothing is today or still to come: the two are explained all the same.
    expect(legendFor(["complete", "partial"])).toEqual(["complete", "partial", "today", "future"]);
    expect(legendFor(STATUSES)).toEqual([...LEGEND]);
    // Day 1 as it is drawn: two marks in the key, not six.
    const state = freshPlan();
    const html = renderToStaticMarkup(createElement(AdherenceSummary, { plan: state.plan, logs: state.logs, today: START, targetsOn: () => state.targets!, units: "imperial" }));
    expect(text(/<ul[^>]*aria-label="What the marks mean"[^>]*>(.*?)<\/ul>/.exec(html)![1])).toBe("Today Coming up");
  });

  it("draws Partial as the same half-filled disc in the grid and in the key, not a second ring beside Fresh start", () => {
    // Half amber (pale in the grid, where a number sits on it), half white, inside one dark amber ring.
    const shape = (cls: string) => /conic-gradient\(rgb\(var\(--streak\)[^)]*\)_0_50%,rgb\(var\(--surface\)\)_50%_100%\)\] shadow-\[inset_0_0_0_[\d.]+px_rgb\(var\(--streak-dark\)\)\]/.test(cls);
    expect(shape(DAY_MARKS.partial.className)).toBe(true);
    expect(shape(DAY_MARKS.partial.swatch!)).toBe(true);
    expect(DAY_MARKS.forgiven.swatch).toBeUndefined();
    expect(DAY_MARKS.forgiven.className).toContain("border-2 border-streak-dark");
  });

  it("keeps the dashed missed ring and the day numbers readable", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const luminance = (token: string) => {
      const channels = new RegExp(`--${token}: (\\d+) (\\d+) (\\d+)`).exec(css)!.slice(1).map((v) => {
        const c = Number(v) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (a: string, b: string) => {
      const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (light + 0.05) / (dark + 0.05);
    };
    expect(DAY_MARKS.missed.className).toContain("border-muted");
    expect(contrast("muted", "surface")).toBeGreaterThanOrEqual(3);
    expect(DAY_MARKS.missed.className).toContain("text-ink");
    expect(contrast("ink", "surface")).toBeGreaterThanOrEqual(4.5);
    expect(DAY_MARKS.future.className).toBe("bg-inset text-muted");
    expect(contrast("muted", "inset")).toBeGreaterThanOrEqual(4.5);
    expect(DAY_MARKS.forgiven.className).toContain("text-streak-dark");
    expect(contrast("streak-dark", "surface")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the trend line of the top card", () => {
  it("is left out while it would repeat Since start, and comes back once it says something else", () => {
    const week1 = { deltaKg: lbToKg(-0.5), fullWeek: false };
    expect(trendLine(week1, "imperial", "\u22120.5 lb")).toBeNull();
    expect(trendLine(week1, "imperial", "\u22121.2 lb")).toBe("Trend \u22120.5 lb");
    expect(trendLine(week1, "imperial")).toBe("Trend \u22120.5 lb");
    // A full week compares other days than Since start does, also when the number happens to be the same.
    expect(trendLine({ ...week1, fullWeek: true }, "imperial", "\u22120.5 lb")).toBe("7-day trend \u22120.5 lb");
    expect(trendLine(null, "imperial", "\u22120.5 lb")).toBeNull();
  });
});

describe("the reset button", () => {
  it("is there when a day was missed and gone when there is nothing to reset", () => {
    const shown = renderToStaticMarkup(createElement(ResetButton, { hasMissedDays: true, onReset: () => {} }));
    expect(text(shown)).toBe("Missed a Day? Tap to Reset Without Guilt");
    expect(shown).toMatch(/^<button/);
    expect(renderToStaticMarkup(createElement(ResetButton, { hasMissedDays: false, onReset: () => {} }))).toBe("");
  });
});

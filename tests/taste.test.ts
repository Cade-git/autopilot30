import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { targetsOn } from "@/lib/checkin";
import { CALORIE_FLOOR } from "@/lib/calc";
import { MEALS } from "@/lib/data/library";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { weekIndexFor } from "@/lib/groceries";
import { adoptDinners } from "@/lib/householdPlan";
import { putMeal, setEaten, swapGroups } from "@/lib/kitchen";
import { isTaste, MAX_VOTES, swappedAway, tasteScorer, vote, voteOf, type Taste } from "@/lib/logic/taste";
import { computeDayMacros } from "@/lib/logic/macros";
import { proteinOf } from "@/lib/mealPool";
import { getMeal } from "@/lib/plan";
import { fromEntries, isNewerKey, toEntries } from "@/lib/sync";
import { nextOpenWeek, replanForTaste } from "@/lib/tastePlan";
import type { AppState, DailyPlan, DietPreference } from "@/lib/types";
import { person, START } from "./foodState";

const STYLES: DietPreference[] = ["everything", "beef_lover", "chicken_lover", "vegetarian"];
const ids = (plan: DailyPlan[], from = 0) => plan.filter((d) => weekIndexFor(d.dayNumber) >= from).flatMap((d) => d.meals.map((m) => m.mealId));
const count = (list: string[], id: string) => list.filter((x) => x === id).length;
const after = (s: AppState, taste: Taste) => replanForTaste({ ...s, taste, tasteWaiting: true }, START);
const fits = (s: AppState, label: string) => {
  for (const day of s.plan) {
    const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets: s.targets! }, day.date);
    const kcal = computeDayMacros(day, calorieTarget, proteinFloorG).calories;
    expect(Math.abs(kcal - calorieTarget), `${label} ${day.date}`).toBeLessThanOrEqual(75);
    expect(kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR[s.profile!.sex]);
  }
};
const weekly = (plan: DailyPlan[]) => {
  const uses = new Map<string, number>();
  for (const day of plan) for (const m of day.meals) uses.set(`${weekIndexFor(day.dayNumber)}|${m.mealId}`, (uses.get(`${weekIndexFor(day.dayNumber)}|${m.mealId}`) ?? 0) + 1);
  return uses;
};

describe("thumbs", () => {
  it("one answer per meal, taken back by the same thumb, and never more than fit", () => {
    let t = vote(undefined, "el001", 1);
    expect(voteOf(t, "el001")).toBe(1);
    t = vote(t, "el001", -1);
    expect(t).toEqual({ up: [], down: ["el001"] });
    expect(vote(t, "el001", 0)).toEqual({ up: [], down: [] });
    for (let n = 0; n < 200; n++) t = vote(t, `x${n}`, n % 2 ? 1 : -1);
    expect(t.up).toHaveLength(MAX_VOTES);
    expect(t.up.at(-1)).toBe("x199");
    expect(JSON.stringify(t).length).toBeLessThan(2000);
    expect(isTaste(t)).toBe(true);
  });
  it("syncs, and refuses anything damaged", () => {
    const s = { ...person(), taste: { up: ["el001"], down: ["el002"] } };
    expect(isNewerKey("taste")).toBe(true);
    expect(fromEntries(toEntries(s), person()).taste).toEqual(s.taste);
    for (const bad of [null, [], {}, { up: ["a"] }, { up: ["a"], down: ["a"] }, { up: [1], down: [] }, { up: ["a", "a"], down: [] }, { up: ["<b>"], down: [] }, { up: [], down: [], more: 1 }]) expect(isTaste(bad)).toBe(false);
  });
  it("puts similar meals up and down with it", () => {
    const beef = MEALS.filter((m) => proteinOf(m) === "beef" && m.slot === "dinner");
    const score = tasteScorer({ taste: { up: beef.slice(0, 4).map((m) => m.id), down: MEALS.filter((m) => proteinOf(m) === "seafood").slice(0, 4).map((m) => m.id) } });
    const mean = (kind: string) => {
      const rest = MEALS.filter((m) => proteinOf(m) === kind).slice(kind === "beef" ? 8 : 4).map(score);
      return rest.reduce((a, b) => a + b, 0) / rest.length;
    };
    expect(mean("beef")).toBeGreaterThan(0.2);
    expect(mean("seafood")).toBeLessThan(-0.2);
  });
});

describe("next week's plan", () => {
  it.each(STYLES)("has more of what they liked and leaves out what they didn't: %s", (style) => {
    const s = person({ style });
    // Meals the month was going to have, liked and disliked in turn.
    const main = [...new Set(ids(s.plan, 1))].filter((id) => ["lunch", "dinner"].includes(getMeal(id).slot));
    const taste = { up: main.filter((_, i) => i % 6 === 0), down: main.filter((_, i) => i % 6 === 3) };
    const next = after(s, taste);
    const sum = (plan: DailyPlan[], list: string[]) => list.reduce((n, id) => n + count(ids(plan, 1), id), 0);
    expect(sum(next.plan, taste.up)).toBeGreaterThan(sum(s.plan, taste.up));
    expect(sum(next.plan, taste.down)).toBeLessThanOrEqual(sum(s.plan, taste.down) * 0.1);
    fits(next, style);
  });
  it("keeps variety: nothing more than twice a week, and a hearted breakfast at most three times", () => {
    for (const style of STYLES) {
      const s = person({ style });
      const up = [...new Set(ids(s.plan))].slice(0, 12);
      for (const [, uses] of weekly(after(s, { up, down: [] }).plan)) expect(uses).toBeLessThanOrEqual(2);
      const loved = s.plan[0].meals.find((m) => m.slot === "breakfast")!.mealId;
      const hearted = weekly(after({ ...s, favoriteMealIds: [loved] }, { up: [loved], down: [] }).plan);
      for (const [key, uses] of hearted) expect(uses, key).toBeLessThanOrEqual(key.endsWith(loved) ? 3 : 2);
      expect(Math.max(...[...hearted].filter(([key]) => key.endsWith(loved)).map(([, uses]) => uses))).toBe(3);
    }
  });
  it("doesn't touch this week, a week already shopped for, or a meal they chose or were invited to", () => {
    const base = person();
    const swapped = putMeal(base, base.plan[15].date, "dinner", MEALS.find((m) => m.slot === "dinner" && !ids(base.plan).includes(m.id) && proteinOf(m) === "beef")!.id);
    const shared = adoptDinners(swapped, [{ date: base.plan[17].date, mealId: base.plan[3].meals.find((m) => m.slot === "dinner")!.mealId }], START);
    const s: AppState = { ...shared, groceryChecks: { "1:onion": true } };
    expect(nextOpenWeek(s, START)).toBe(2);
    const next = after(s, { up: [], down: [...new Set(ids(s.plan))].slice(0, 20) });
    expect(next.plan.slice(0, 14)).toEqual(s.plan.slice(0, 14));
    for (const i of [15, 17]) expect(next.plan[i].meals.find((m) => m.slot === "dinner")!.mealId).toBe(s.plan[i].meals.find((m) => m.slot === "dinner")!.mealId);
    expect(next.tasteWaiting).toBeUndefined();
    fits(next, "kept");
  });
  it("stays within 75 calories for many tastes, people and days", () => {
    for (const [n, who] of [{}, { style: "vegetarian" }, { dislikes: ["dairy", "gluten"] }, { sex: "male", startLb: 235, goalLb: 205 }, { startLb: 135, goalLb: 122 }].entries()) {
      const s = person(who as Parameters<typeof person>[0]);
      const all = [...new Set(ids(s.plan))];
      for (let k = 0; k < 6; k++) fits(after(s, { up: all.filter((_, i) => (i * 7 + k + n) % 5 === 0), down: all.filter((_, i) => (i * 7 + k + n) % 5 === 1) }), `${JSON.stringify(who)} ${k}`);
    }
  });
  it("remembers in the next month, and the last week waits for it", () => {
    const s = person();
    expect(nextOpenWeek(s, s.plan[29].date)).toBeNull();
    const down = [...new Set(ids(s.plan))].filter((id) => getMeal(id).slot === "dinner").slice(0, 8);
    const { id: _id, startDate: _start, createdAt: _at, ...answers } = s.profile!;
    const next = applyLocalQuiz({ ...s, taste: { up: [], down } }, answers, addDays(START, 30)) as AppState;
    expect(next.taste).toEqual({ up: [], down });
    expect(down.reduce((n, id) => n + count(ids(next.plan), id), 0)).toBeLessThanOrEqual(1);
  });
});

describe("swaps", () => {
  it("count a little against the meal they replaced", () => {
    const s = person();
    const old = s.plan[0].meals.find((m) => m.slot === "dinner")!.mealId;
    const other = swapGroups(s, START, "dinner", START);
    const swapped = putMeal(s, START, "dinner", [...other.have, ...other.one, ...other.rest][0].meal.id);
    expect(swappedAway(swapped.plan)).toEqual([old]);
    expect(tasteScorer({ away: [old] })(getMeal(old))).toBeLessThan(0);
    expect(swappedAway(setEaten(s, START, "dinner", true).plan)).toEqual([]);
  });
  it("offer liked meals first and disliked ones last", () => {
    const s = person();
    const list = (t?: Taste) => { const g = swapGroups({ ...s, taste: t }, START, "dinner", START); return [...g.have, ...g.one, ...g.rest].map((c) => c.meal.id); };
    const plain = list();
    const [first, last] = [plain[0], plain.at(-1)!];
    const voted = list({ up: [last], down: [first] });
    expect(voted[0]).toBe(last);
    // There are plenty of others, so it isn't offered at all.
    expect(voted).not.toContain(first);
  });
});

describe("the message after a thumb", () => {
  it("stays off Mark Eaten and Swap Meal, and goes soon", () => {
    const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    expect(read("components/meals/TasteButtons.tsx")).toContain("{ top: thumbTop > 90, durationMs: 3500 }");
    expect(read("components/ui/Toast.tsx")).toContain('top-[calc(8px+env(safe-area-inset-top))]');
  });
});

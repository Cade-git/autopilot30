import { describe, expect, it } from "vitest";
import { targetsOn } from "@/lib/checkin";
import { addDays } from "@/lib/dates";
import { isMeatless } from "@/lib/eatingStyle";
import { MEALS } from "@/lib/data/library";
import { foodsOfMeal } from "./householdHelpers";
import { cookedFor, householdSize, isCookedForMe, isHousehold, newPerson, nobodyAvoids, platesFor, tableFor, withSize } from "@/lib/household";
import { adoptDinners, fitHousehold, releaseDinners, setTable, takeView } from "@/lib/householdPlan";
import { weekIndexFor } from "@/lib/groceries";
import { groceryItems, keepTicks, setEaten, toggleGroceryItem } from "@/lib/kitchen";
import { dislikesIn } from "@/lib/logic/foodPrefs";
import { getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, HouseholdPerson } from "@/lib/types";
import { householdView, memberTable, NO_HOUSEHOLD, type HouseholdRows } from "@/lib/householdView";
import { person, START } from "./foodState";

const eater = (id: string, more: Partial<HouseholdPerson> = {}): HouseholdPerson => ({ ...newPerson(id), ...more });
const home = (people: HouseholdPerson[], more = {}, who: Parameters<typeof person>[0] = {}): AppState => ({ ...person(who), household: { people, ...more } });
const dinner = (s: AppState, i: number) => s.plan[i].meals.find((m) => m.slot === "dinner")!;
const kcal = (s: AppState, i: number) => {
  const t = targetsOn({ targets: s.targets!, adjustments: [] }, s.plan[i].date);
  const portions = dayPortions(s.plan[i], t.calorieTarget, t.proteinFloorG);
  return s.plan[i].meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * portions[m.slot].portion, 0);
};
const inBand = (s: AppState) => s.plan.forEach((_, i) => {
  expect(Math.abs(kcal(s, i) - s.targets!.calorieTarget), `day ${i + 1}`).toBeLessThanOrEqual(75);
  expect(kcal(s, i)).toBeGreaterThanOrEqual(s.targets!.calorieTarget === 1350 ? 1350 - 75 : 1350);
});
const mostInAWeek = (s: AppState) => {
  const uses = new Map<string, number>();
  for (const d of s.plan) for (const m of d.meals.filter((x) => x.slot !== "snack")) {
    const key = `${weekIndexFor(d.dayNumber)}|${m.mealId}`;
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return Math.max(...uses.values());
};

describe("household size", () => {
  it("goes from 1 to 4 and keeps the people who were there first", () => {
    const three = withSize(undefined, 3)!;
    expect(three.people).toHaveLength(2);
    three.people[0].name = "Sam";
    expect(withSize(three, 9)!.people).toHaveLength(3);
    expect(withSize(three, 2)!.people.map((p) => p.name)).toEqual(["Sam"]);
    expect(withSize(three, 1)).toBeUndefined();
    expect(householdSize({ household: three })).toBe(3);
  });
  it("syncs, and refuses anything damaged", () => {
    const s = home([eater("a", { name: "Sam", avoid: ["dairy"] })], { lunch: true });
    expect(fromEntries(toEntries(s), person()).household).toEqual(s.household);
    for (const bad of [null, {}, { people: [1] }, { people: [eater("a"), eater("a")] }, { people: [eater("a", { plate: "huge" as never })] }, { people: ["a", "b", "c", "d"].map((id) => eater(id)) }, { people: [eater("a", { name: "x".repeat(25) })] }]) {
      expect(isHousehold(bad)).toBe(false);
    }
  });
});

describe("cooking for more", () => {
  it("adds everybody's dinner to the groceries and leaves breakfast, lunch and the person's own plate alone", () => {
    const alone = person();
    const s = home([eater("a"), eater("b", { plate: "small" })]);
    for (const [i, day] of s.plan.slice(0, 7).entries()) {
      const plates = platesFor(s, day, "dinner");
      expect(plates).toHaveLength(2);
      expect(plates[1].portion).toBeLessThanOrEqual(plates[0].portion);
      expect(platesFor(s, day, "lunch")).toEqual([]);
      expect(kcal(s, i)).toBe(kcal(alone, i));
    }
    const qty = (x: AppState) => new Map(groceryItems(x, 0, START).map((item) => [item.key, item.food.qty]));
    const before = qty(alone);
    const after = qty(s);
    for (const [key, amount] of before) expect(after.get(key) ?? 0).toBeGreaterThanOrEqual(amount);
    expect([...after].filter(([key, amount]) => amount > (before.get(key) ?? 0)).length).toBeGreaterThan(5);
  });
  it("counts lunch and breakfast only when asked", () => {
    const s = home([eater("a")], { lunch: true });
    expect(platesFor(s, s.plan[0], "lunch")).toHaveLength(1);
    expect(platesFor(s, s.plan[0], "breakfast")).toHaveLength(0);
    expect(platesFor(s, s.plan[0], "snack")).toHaveLength(0);
  });
  it("takes the whole table's food out of the kitchen, and puts it back", () => {
    let s = home([eater("a"), eater("b")]);
    for (const item of groceryItems(s, 0, START)) s = toggleGroceryItem(s, 0, item.key, START);
    const ate = setEaten(s, START, "dinner", true);
    const used = foodsOfMeal(s, 0, "dinner");
    const key = [...used.keys()].find((k) => s.stock![k] && ate.stock![k])!;
    expect(s.stock![key].qty - ate.stock![key].qty).toBeCloseTo(used.get(key)!, 1);
    expect(setEaten(ate, START, "dinner", false).stock![key].qty).toBeCloseTo(s.stock![key].qty, 5);
  });
  it("shows nobody a plate when dinner is eaten out", () => {
    const s = home([eater("a")]);
    dinner(s, 0).fastFoodOrderId = "x";
    expect(platesFor(s, s.plan[0], "dinner")).toEqual([]);
  });
});

describe("everybody's dislikes and diets", () => {
  it("picks dinners everyone eats, on target, with no meal more than twice a week", () => {
    for (const avoid of [["dairy"], ["gluten"], ["fish_seafood", "mushrooms"], ["pork", "beef"]]) {
      const s = fitHousehold(home([eater("a", { avoid })]), START);
      s.plan.forEach((_, i) => expect(dislikesIn(getMeal(dinner(s, i).mealId), avoid)).toEqual([]));
      expect(mostInAWeek(s)).toBeLessThanOrEqual(2);
      inBand(s);
      // Doing it again changes nothing.
      expect(fitHousehold(s, START)).toBe(s);
    }
  });
  it("keeps the person's own dislikes, and never leaves them a meatless dinner", () => {
    const s = fitHousehold(home([eater("a", { avoid: ["dairy"] })], {}, { dislikes: ["fish_seafood"] }), START);
    s.plan.forEach((_, i) => {
      expect(dislikesIn(getMeal(dinner(s, i).mealId), ["fish_seafood", "dairy"])).toEqual([]);
      expect(isMeatless(getMeal(dinner(s, i).mealId))).toBe(false);
    });
  });
  it("leaves eaten dinners, past days and swaps alone", () => {
    const s = home([eater("a", { avoid: ["chicken", "beef", "pork"] })]);
    dinner(s, 0).eaten = true;
    dinner(s, 1).swapCount = 1;
    const fitted = fitHousehold(s, START);
    expect(dinner(fitted, 0).mealId).toBe(dinner(s, 0).mealId);
    expect(dinner(fitted, 1).mealId).toBe(dinner(s, 1).mealId);
  });
  it("gives a vegetarian a side swap they can eat, and buys it", () => {
    const s = fitHousehold(home([eater("a", { name: "Sam", vegetarian: true, avoid: ["nuts"] }), eater("b")]), START);
    const names = new Set<string>();
    for (const day of s.plan) {
      const [side, same] = platesFor(s, day, "dinner");
      expect(side.kind).toBe("side");
      expect(isMeatless(side.meal)).toBe(true);
      expect(dislikesIn(side.meal, ["nuts"])).toEqual([]);
      expect(same.kind).toBe("same");
      expect(platesFor(s, day, "dinner")[0].meal.id).toBe(side.meal.id);
      expect(cookedFor(s)(day, "dinner")).toHaveLength(2);
      names.add(side.meal.id);
    }
    expect(names.size).toBeGreaterThan(5);
    const list = groceryItems(s, 0, START);
    expect(list.some((item) => item.mealIds.includes(platesFor(s, s.plan[0], "dinner")[0].meal.id))).toBe(true);
  });
  it("falls back to a side swap when no dinner suits everyone", () => {
    const everything = ["chicken", "beef", "pork", "fish_seafood", "Turkey", "Lamb"];
    const s = fitHousehold(home([eater("a", { avoid: everything })]), START);
    const stuck = s.plan.filter((day) => !nobodyAvoids(s, getMeal(day.meals.find((m) => m.slot === "dinner")!.mealId)));
    for (const day of stuck) expect(["side"]).toContain(platesFor(s, day, "dinner")[0].kind);
    inBand(s);
  });
});

describe("both apps together", () => {
  const rows: HouseholdRows = { cook: "u1", members: [{ user: "u2", person: "a", name: "Sam", shareOwn: true }], invites: [], checks: [] };
  const look = (who: string, cook: AppState, sam: AppState, checks: HouseholdRows["checks"] = []) =>
    householdView(who, { ...rows, checks }, new Map([["u1", cook], ["u2", sam]]), START);
  it("settle on one dinner everybody eats, each at their own size", () => {
    let cook: AppState = { ...home([eater("a")], { me: "Dana", invited: true }, { startLb: 230, goalLb: 180 }), planId: "c" };
    let sam: AppState = { ...person({ startLb: 150, goalLb: 130, dislikes: ["dairy"] }), planId: "s" };
    for (let i = 0; i < 2; i++) {
      cook = takeView(cook, look("u1", cook, sam), START).state;
      sam = takeView(sam, look("u2", cook, sam), START).state;
    }
    expect(cook.linked!.a.name).toBe("Sam");
    cook.plan.slice(0, 14).forEach((day, i) => {
      expect(dislikesIn(getMeal(dinner(cook, i).mealId), ["dairy"])).toEqual([]);
      expect(dinner(sam, i).mealId).toBe(dinner(cook, i).mealId);
      const [plate] = platesFor(cook, day, "dinner");
      expect(plate).toMatchObject({ name: "Sam", kind: "same" });
      const t = sam.targets!;
      expect(plate.portion).toBeCloseTo(dayPortions(sam.plan[i], t.calorieTarget, t.proteinFloorG).dinner.portion, 5);
    });
    inBand(cook);
    inBand(sam);
    // Dana cooks one plate for Sam, so none of Sam's lunches is made of it.
    for (let i = 0; i < 14; i++) expect(sam.plan[i + 1].meals.find((m) => m.slot === "lunch")!.mealId).not.toBe(dinner(sam, i).mealId);
    // Nothing left to change.
    expect(takeView(cook, look("u1", cook, sam), START).state).toBe(cook);
    const seen = look("u2", cook, sam);
    expect(takeView(sam, seen, START).state).toBe(sam);
    expect(memberTable(seen, START, dinner(sam, 0).mealId, 1)).toMatchObject({ cook: "Dana", count: 2 });
    // A new plan of Sam's own still has the shared dinners.
    const fresh = setTable({ ...person({ startLb: 150, goalLb: 130, dislikes: ["dairy"] }), sharedDinners: sam.sharedDinners }, seen.dinners, START);
    expect(dinner(fresh, 3).mealId).toBe(dinner(cook, 3).mealId);
    // Taken off: their own dinners come back.
    expect(takeView(sam, NO_HOUSEHOLD, START).state.sharedDinners).toBeUndefined();
  });
  it("puts what somebody else bought in the cook's kitchen, once", () => {
    const cook: AppState = { ...home([eater("a")], { invited: true }), planId: "c" };
    const item = groceryItems(cook, 0, START).find((i) => i.aisle === "meat_deli")!;
    const checks = [{ seq: 7, user: "u1", plan: "c", week: 0, key: item.key, checked: true }, { seq: 8, user: "u1", plan: "old", week: 0, key: item.key, checked: false }];
    const seen = look("u1", cook, person(), checks);
    const { state, done } = takeView(cook, seen, START);
    expect(done).toEqual([7, 8]);
    expect(state.stock![item.food.key].qty).toBeCloseTo(item.food.qty, 5);
    expect(takeView(state, seen, START).state.stock).toEqual(state.stock);
  });
  it("keeps what was bought when a dinner they both ate is over", () => {
    const WEEK = ["breakfast", "lunch", "dinner", "snack"] as const;
    const eatAll = (s: AppState, date: string) => WEEK.reduce((next, slot) => (next.plan.find((d) => d.date === date)!.meals.some((m) => m.slot === slot) ? setEaten(next, date, slot, true) : next), s);
    const bought = (s: AppState) => Object.keys(s.groceryChecks).filter((key) => s.groceryChecks[key]).sort();
    for (const [startLb, plate, dislikes] of [[180, "regular", ["dairy"]], [180, "regular", []], [140, "large", ["dairy"]]] as const) {
      let cook: AppState = { ...home([eater("a", { plate })], { me: "Dana", invited: true }), planId: "c" };
      let sam: AppState = { ...person({ startLb, goalLb: startLb - 20, dislikes: [...dislikes] }), planId: "s" };
      const at = (who: string, today: string) => householdView(who, rows, new Map([["u1", cook], ["u2", sam]]), today);
      for (let i = 0; i < 2; i++) {
        cook = takeView(cook, at("u1", START), START).state;
        sam = takeView(sam, at("u2", START), START).state;
      }
      cook = groceryItems(cook, 0, START).reduce((s, item) => toggleGroceryItem(s, 0, item.key, START), cook);
      const all = bought(cook);
      for (let i = 1; i < 7; i++) {
        const today = addDays(START, i);
        cook = eatAll(cook, addDays(today, -1));
        sam = eatAll(sam, addDays(today, -1));
        cook = takeView(cook, at("u1", today), today).state;
        expect(bought(cook), `${startLb} ${plate} day ${i + 1}`).toEqual(all);
        expect(takeView(cook, at("u1", today), today).state).toBe(cook);
        // Their second phone starts without what was known before.
        const second = takeView({ ...cook, linked: undefined }, at("u1", today), today).state;
        expect(groceryItems(second, 0, today), `second phone, day ${i + 1}`).toEqual(groceryItems(cook, 0, today));
        // So does the list the server makes for the others.
        expect(at("u2", today).lists[0].weeks[0].items.filter((item) => !item.checked)).toEqual([]);
      }
    }
  });
  it("keeps the plate a dinner was bought for when it changes afterwards, until the plan is over", () => {
    const cook: AppState = { ...home([eater("a")], { invited: true }), planId: "c" };
    const next = addDays(START, 1);
    const view = (dinners: Record<string, [string, number]>) => ({ ...NO_HOUSEHOLD, role: "cook" as const, me: "cook", people: { a: { name: "Sam", avoid: [], dinners } } });
    const known = takeView(cook, view({ [addDays(START, -9)]: ["x", 1], [START]: ["x", 1], [next]: ["y", 1] }), next).state;
    expect(takeView(known, view({ [START]: ["x", 2], [next]: ["y", 2] }), next).state.linked!.a.dinners).toEqual({ [START]: ["x", 1], [next]: ["y", 2] });
  });
});

describe("what to cook", () => {
  it("counts every plate and tomorrow's lunch", () => {
    const s = home([eater("a"), eater("b", { vegetarian: true })]);
    const i = s.plan.findIndex((d) => d.meals.some((m) => m.slot === "dinner" && m.batchRole === "cook"));
    const table = tableFor(s, s.plan[i], "dinner", 1.2, 1)!;
    expect(table).toMatchObject({ count: 3, lunches: 1, saved: 1, cooked: isMeatless(getMeal(dinner(s, i).mealId)) ? 4 : 3 });
    expect(table.total).toBeCloseTo(2.2 + table.plates.filter((p) => !p.meal).reduce((sum, p) => sum + p.portion, 0), 5);
    const all = tableFor({ ...s, household: { ...s.household!, lunch: true } }, s.plan[i], "dinner", 1.2, 1)!;
    expect(all.lunches).toBeGreaterThan(1);
  });
});

describe("somebody who joined", () => {
  const shared = (s: AppState) => s.plan.map((d) => ({ date: d.date, mealId: d.meals.find((m) => m.slot === "dinner")!.mealId }));
  it("gets the household's dinners at their own size, inside their own target", () => {
    const cook = person({ startLb: 240, goalLb: 190 });
    const mine = person({ startLb: 150, goalLb: 130, style: "chicken_lover" });
    const s = adoptDinners(mine, shared(cook), START);
    s.plan.forEach((_, i) => expect(dinner(s, i).mealId).toBe(dinner(cook, i).mealId));
    inBand(s);
    s.plan.forEach((d) => expect(new Set(d.meals.map((m) => m.mealId)).size).toBe(d.meals.length));
    expect(adoptDinners(s, shared(cook), START)).toBe(s);
  });
  it("doesn't have the shared dinner on their own list, but has their own meals", () => {
    const cook = person();
    const s = adoptDinners(person({ startLb: 150, goalLb: 130 }), shared(cook), START);
    const list = groceryItems(s, 0, START);
    const lunches = new Set(s.plan.flatMap((d) => d.meals.filter((m) => m.slot !== "dinner").map((m) => m.mealId)));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((item) => item.mealIds.every((id) => lunches.has(id)))).toBe(true);
    expect(isCookedForMe(s, START, dinner(s, 0))).toBe(true);
  });
  it("keeps a dinner they swap, until the cook changes that night", () => {
    const cook = person();
    const s = adoptDinners(person({ startLb: 150, goalLb: 130 }), shared(cook), START);
    const other = MEALS.find((m) => m.slot === "dinner" && !isMeatless(m) && !s.plan[0].meals.some((x) => x.mealId === m.id))!.id;
    const swapped = { ...s, plan: s.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: other, swapCount: 1 } : m)) })) };
    expect(dinner(adoptDinners(swapped, shared(cook), START), 0).mealId).toBe(other);
    const changed = shared(cook).map((d, i) => (i ? d : { ...d, mealId: dinner(cook, 9).mealId }));
    expect(dinner(adoptDinners(swapped, changed, START), 0).mealId).toBe(dinner(cook, 9).mealId);
  });
  it("never gets a dish they avoid or can't eat", () => {
    const cook = person();
    const veg = adoptDinners(person({ style: "vegetarian" }), shared(cook), START);
    veg.plan.forEach((_, i) => expect(isMeatless(getMeal(dinner(veg, i).mealId))).toBe(true));
    const picky = adoptDinners(person({ dislikes: ["chicken"] }), shared(cook), START);
    picky.plan.forEach((_, i) => expect(dislikesIn(getMeal(dinner(picky, i).mealId), ["chicken"])).toEqual([]));
  });
  it("has their own dinners back after leaving, still on target", () => {
    const cook = person();
    const s = adoptDinners(person({ startLb: 150, goalLb: 130 }), shared(cook), START);
    const left = releaseDinners(s, START);
    expect(left.sharedDinners).toBeUndefined();
    inBand(left);
    expect(left.plan.filter((_, i) => dinner(left, i).mealId === dinner(s, i).mealId).length).toBeLessThan(4);
    expect(releaseDinners(left, START)).toBe(left);
  });
  it("is served what their own plan says", () => {
    const s = { ...home([eater("a", { plate: "large" })]), linked: { a: { name: "Sam", avoid: [], dinners: { [START]: [dinner(person(), 0).mealId, 1.25] as [string, number] } } } };
    expect(platesFor(s, s.plan[0], "dinner")[0]).toMatchObject({ name: "Sam", portion: 1.25, kind: "same" });
    const veg = { ...s, linked: { a: { name: "Sam", avoid: [], vegetarian: true, dinners: { [START]: [MEALS.find((m) => m.slot === "dinner" && isMeatless(m))!.id, 1] as [string, number] } } } };
    expect(platesFor(veg, veg.plan[0], "dinner")[0].kind).toBe("own");
    expect(cookedFor(veg)(veg.plan[0], "dinner")).toEqual([]);
  });
});

describe("a household and what was already bought", () => {
  it("puts a ticked food back on the list for somebody who joins the table, and keeps the other ticks", () => {
    const alone = person();
    const ticked = groceryItems(alone, 0, START).reduce((s, item) => toggleGroceryItem(s, 0, item.key, START), alone);
    const next = keepTicks(ticked, setTable({ ...ticked, household: { people: [eater("a", { plate: "large" })] } }, [], START), START, { rebuilt: true });
    const before = Object.keys(ticked.groceryChecks).filter((key) => ticked.groceryChecks[key]);
    const after = Object.keys(next.groceryChecks).filter((key) => next.groceryChecks[key]);
    expect(after.length).toBeGreaterThan(0);
    expect(after.length).toBeLessThan(before.length);
    expect(Object.keys(next.stock!)).toEqual(expect.arrayContaining(Object.keys(ticked.stock!)));
  });
  it("never replaces a lunch that is in the fridge already", () => {
    const start = person();
    const i = start.plan.findIndex((d) => d.meals.some((m) => m.slot === "dinner" && m.batchRole === "cook"));
    const cooked = setEaten(start, start.plan[i].date, "dinner", true);
    const lunch = cooked.plan[i + 1].meals.find((m) => m.slot === "lunch")!;
    const avoid = ["chicken", "beef", "pork", "fish_seafood", "Turkey"];
    const s = fitHousehold({ ...cooked, household: { lunch: true, people: [eater("a", { avoid })] } }, start.plan[i].date);
    expect(s.plan).not.toBe(cooked.plan);
    expect(s.plan[i + 1].meals.find((m) => m.slot === "lunch")).toMatchObject({ mealId: lunch.mealId, batchRole: "leftover" });
  });
});

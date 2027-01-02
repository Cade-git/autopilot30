import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FreezeTip } from "@/components/groceries/FreezeTip";
import { MEALS } from "@/lib/data/library";
import { addDays } from "@/lib/dates";
import { cookWithin, shelfLife } from "@/lib/freshness";
import { buildGroceryList, checkKey } from "@/lib/groceries";
import { ateSomethingElse, clearGroceries, doneShopping, freezeTip, froze, groceryItems, putMeal, setEaten, swapGroups, toggleGroceryItem, toThaw, bestSoon } from "@/lib/kitchen";
import { mealIsPlannable } from "@/lib/logic/foodPrefs";
import { bestBy, isStockItem, mealFoods } from "@/lib/logic/inventory";
import { foodAmount, isStapleName, storeAmount } from "@/lib/logic/storeFoods";
import { isMeatless } from "@/lib/mealPool";
import { getMeal } from "@/lib/plan";
import { dayPortions, slotBudget } from "@/lib/portions";
import { smartReminder } from "@/lib/smartReminder";
import type { Aisle, AppState, StockItem } from "@/lib/types";
import { person, START } from "./foodState";

const at = (n: number) => addDays(START, n - 1);
const sold = (name: string, qty: number, unit: string, aisle: Aisle) => { const a = storeAmount(foodAmount({ name, qty, unit, aisle })); return [a.qty, a.unit]; };
/** Everything on this week's list bought on day 1. */
const shopped = (s: AppState): AppState => groceryItems(s, 0, START).reduce((state, item) => toggleGroceryItem(state, 0, item.key, START), s);
const qty = (s: AppState, key: string) => s.stock?.[key]?.qty ?? 0;
const have = (name: string, aisle: Aisle, grams: number, boughtOn: string, unit?: string): [string, StockItem] => {
  const food = foodAmount({ name, qty: grams, unit: unit ?? "g", aisle });
  return [food.key, { name: food.name, aisle, qty: food.qty, unit: food.unit, boughtOn }];
};

describe("store units", () => {
  it("rounds up to what a store sells", () => {
    expect(sold("93/7 lean ground beef", 5.92, "oz", "meat_deli")).toEqual([1, "lb"]); // 0.37 lb
    expect(sold("Large eggs", 7, "count", "dairy_eggs")).toEqual([1, "dozen"]);
    expect(sold("Large eggs", 13, "count", "dairy_eggs")[0]).toBe(2);
  });
  it("lists each food once for a week, always enough and never a strange fraction", () => {
    for (const style of ["everything", "beef_lover", "chicken_lover", "vegetarian"] as const) {
      const s = person({ style });
      for (let week = 0; week < 4; week++) {
        const list = buildGroceryList(s.plan, week, {}, () => s.targets!.calorieTarget);
        expect(new Set(list.map((i) => i.key)).size).toBe(list.length);
        for (const item of list) {
          expect(Number.isInteger(item.qty * 4), `${item.name} ${item.qty} ${item.unit}`).toBe(true);
          expect(item.food.name, item.key).toBeTruthy();
        }
      }
    }
  });
});

describe("the kitchen nobody has to look after", () => {
  it("fills when an item is checked off, with its amount and date, and empties when the check is taken back", () => {
    const s = person();
    const item = groceryItems(s, 0, START).find((i) => i.aisle === "meat_deli")!;
    const bought = toggleGroceryItem(s, 0, item.key, START);
    expect(bought.stock![item.food.key]).toMatchObject({ qty: Math.round(item.food.qty * 100) / 100, unit: item.food.unit, boughtOn: START });
    expect(isStockItem(bought.stock![item.food.key])).toBe(true);
    expect(bought.groceryChecks[checkKey(0, item.key)]).toBe(true);
    const undone = toggleGroceryItem(bought, 0, item.key, START);
    expect(qty(undone, item.food.key)).toBe(0);
  });
  it("adds everything checked with Done shopping, once", () => {
    const s = person();
    const items = groceryItems(s, 0, START).slice(0, 5);
    // Checked by an older app, which kept no kitchen.
    const old = { ...s, groceryChecks: Object.fromEntries(items.map((i) => [checkKey(0, i.key), true])) };
    const done = doneShopping(old, 0, START);
    expect(done.count).toBe(5);
    for (const i of items.filter((x) => !isStapleName(x.food.name))) expect(qty(done.state, i.food.key), i.name).toBe(i.food.qty);
    expect(doneShopping(done.state, 0, START).state).toBe(done.state);
    expect(Object.values(clearGroceries(done.state, 0, START).stock!).every((x) => x.qty === 0)).toBe(true);
  });
  it("subtracts an eaten meal at its portion, and gives it back when it wasn't eaten", () => {
    const s = shopped(person());
    const dinner = s.plan[0].meals.find((m) => m.slot === "dinner")!;
    const portion = dayPortions(s.plan[0], s.targets!.calorieTarget, s.targets!.proteinFloorG).dinner.portion;
    const eaten = setEaten(s, START, "dinner", true);
    const foods = mealFoods(getMeal(dinner.mealId), portion);
    expect(foods.length).toBeGreaterThan(0);
    for (const food of foods) expect(qty(eaten, food.key), food.name).toBeCloseTo(Math.max(0, qty(s, food.key) - food.qty), 0);
    const back = setEaten(eaten, START, "dinner", false);
    for (const food of foods) expect(qty(back, food.key), food.name).toBeCloseTo(qty(s, food.key), 0);
  });
  it("never tracks salt, oil or spices", () => {
    const s = shopped(person());
    expect(Object.values(s.stock!).some((item) => isStapleName(item.name))).toBe(false);
    for (const name of ["Salt", "Olive oil", "Canola oil", "Black pepper", "Taco seasoning mix"]) expect([name, isStapleName(name)]).toEqual([name, true]);
    for (const name of ["Red bell pepper", "Chicken breast"]) expect([name, isStapleName(name)]).toEqual([name, false]);
  });
  it("eating off plan keeps the food at home", () => {
    const s = shopped(person());
    const next = ateSomethingElse(s, START, "dinner", { orderId: "est_medium" });
    for (const [key, item] of Object.entries(s.stock!)) expect(qty(next, key), item.name).toBe(item.qty);
  });
});

describe("swapping with what is at home", () => {
  it("is never empty, in any style, on any day", () => {
    for (const style of ["everything", "beef_lover", "chicken_lover", "vegetarian"] as const) {
      const s = person({ style });
      for (const day of s.plan.slice(0, 10)) for (const m of day.meals) {
        const groups = swapGroups(s, day.date, m.slot, START);
        expect(groups.have.length + groups.one.length + groups.rest.length, `${style} ${m.slot}`).toBeGreaterThan(0);
      }
    }
  });
  it("ranks what is at home first, says what is missing, and keeps calories, style and dislikes", () => {
    const s = shopped(person({ dislikes: ["fish_seafood"] }));
    const budget = slotBudget(s.plan[2], "dinner", s.targets!.calorieTarget);
    let grouped = 0;
    for (const slot of ["lunch", "dinner"] as const) {
      const groups = swapGroups(s, at(3), slot, START);
      grouped += groups.have.length + groups.one.length;
      for (const c of groups.have) expect(c.missing).toEqual([]);
      for (const c of groups.one) expect(c.missing).toHaveLength(1);
      for (const c of groups.rest) expect(c.missing.length).toBeGreaterThan(1);
      for (const c of [...groups.have, ...groups.one, ...groups.rest]) {
        expect(mealIsPlannable(c.meal, ["fish_seafood"]), c.meal.name).toBe(true);
        expect(isMeatless(c.meal), c.meal.name).toBe(false);
      }
    }
    expect(grouped).toBeGreaterThan(0);
    for (const c of swapGroups(s, at(3), "dinner", START).rest) expect(Math.abs(c.meal.calories * c.portion - budget), c.meal.name).toBeLessThanOrEqual(150);
  });
  it("puts only what is missing on the list after a swap", () => {
    const s = shopped(person());
    const { have: free, one } = swapGroups(s, at(3), "dinner", START);
    const unchecked = (state: AppState) => groceryItems(state, 0, START).filter((i) => !i.checked).map((i) => i.food.name.toLowerCase());
    expect(unchecked(s)).toEqual([]);
    if (free.length) expect(unchecked(putMeal(s, at(3), "dinner", free[0].meal.id))).toEqual([]);
    expect(one.length).toBeGreaterThan(0);
    expect(unchecked(putMeal(s, at(3), "dinner", one[0].meal.id))).toEqual([one[0].missing[0].toLowerCase()]);
  });
});

describe("freshness", () => {
  it("knows how long things keep, guesses carefully by aisle, and tracks nothing it can't place", () => {
    expect(["93/7 lean ground beef", "Boneless skinless chicken breast", "Atlantic salmon fillet"].map((n) => shelfLife(n, "meat_deli")!.days).every((d) => d >= 1 && d <= 2)).toBe(true);
    expect(shelfLife("Sirloin steak, trimmed", "meat_deli")!.days).toBeGreaterThanOrEqual(3);
    expect(shelfLife("Sirloin steak, trimmed", "meat_deli")!.days).toBeLessThanOrEqual(5);
    expect(shelfLife("Mystery roll", "meat_deli")).toMatchObject({ days: 2, meat: true });
    expect(shelfLife("Mystery thing")).toBeNull();
    expect(shelfLife("Frozen peas", "pantry_frozen")).toBeNull();
    for (const meal of MEALS) expect(cookWithin(meal), meal.name).toBeGreaterThan(0);
  });
  it("suggests freezing meat for later in the week, extends its date in one tap, and says when to thaw it", () => {
    let s = person();
    const item = groceryItems(s, 0, START).find((i) => freezeTip(s, i, START));
    expect(item, "some meat this week is for a later day").toBeDefined();
    s = toggleGroceryItem(s, 0, item!.key, START);
    const before = bestBy(s.stock![item!.food.key])!;
    s = froze(s, item!.food.key, START);
    expect(bestBy(s.stock![item!.food.key])! > before).toBe(true);
    expect(freezeTip(s, item!, START)).toBeNull();
    const cooked = s.plan.find((d) => d.date > at(1) && d.meals.some((m) => mealFoods(getMeal(m.mealId)).some((f) => f.key === item!.food.key)))!;
    expect(toThaw(s, addDays(cooked.date, -1))!.foods).toContain(s.stock![item!.food.key].name);
    expect(freezeTip(s, { ...item!, neededOn: at(2), neededFrom: at(2) }, START)).toBeNull(); // cooked soon enough
  });
  it("says Use soon only on a meal that uses the food, near its date", () => {
    const s = person();
    const dinner = s.plan[1].meals.find((m) => m.slot === "dinner")!;
    const food = getMeal(dinner.mealId).ingredients.find((i) => shelfLife(i.name, i.aisle))!;
    const { days } = shelfLife(food.name, food.aisle)!;
    const [key, item] = have(food.name, food.aisle, 5000, addDays(at(2), 1 - days));
    const home = { ...s, stock: { [key]: item } };
    expect(bestSoon(home, at(2), "dinner", at(2))).toEqual([item.name]);
    expect(bestSoon({ ...s, stock: { [key]: { ...item, frozenOn: at(1) } } }, at(2), "dinner", at(2))).toEqual([]);
    expect(bestSoon(s, at(2), "dinner", at(2))).toEqual([]);
  });
});

describe("the one smart reminder", () => {
  const plain = (s: AppState): AppState => ({ ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => m) })) });
  /** Chicken bought on Monday that the plan doesn't use any more. */
  const withChicken = (dislikes: string[] = []) => {
    const s = plain(person({ style: "beef_lover", dislikes }));
    const [key, item] = have("Boneless skinless chicken thigh", "meat_deli", 1500, at(1));
    const uses = (id: string) => mealFoods(getMeal(id)).some((f) => f.key === key);
    const beef = MEALS.find((m) => m.slot === "dinner" && m.protein === "beef")!.id;
    const pantry = Object.fromEntries(MEALS.flatMap((m) => m.ingredients).filter((i) => i.name !== "Boneless skinless chicken thigh" && !shelfLife(i.name, i.aisle)).map((i) => have(i.name, i.aisle, 5000, at(1))));
    return { s: { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => (uses(m.mealId) ? { ...m, mealId: beef, originalMealId: beef } : m)) })), stock: { ...pantry, [key]: item } } as AppState, key };
  };
  it("names the real food and the day, in soft words, with a meal that fits", () => {
    const { s } = withChicken();
    const note = smartReminder(s, at(2))!;
    expect(note).not.toBeNull();
    expect(note.body).toMatch(/chicken thigh.* you bought Monday may need using soon/i);
    expect(note.body).toContain("Dates are estimates. When in doubt, throw it out.");
    expect(readFileSync("components/screens/Today.tsx", "utf8")).toMatch(/\{DATES_NOTE\}/);
    // On Groceries the note rides with the freezer tip, and the tip as drawn carries it word for word.
    expect(readFileSync("components/screens/Groceries.tsx", "utf8")).toContain("<FreezeTip");
    const tip = renderToStaticMarkup(createElement(FreezeTip, { tip: { key: "chicken thigh", name: "Chicken thighs, boneless", some: true, raised: 0, until: 0, row: "chicken thigh" }, onFroze: () => {}, onDismiss: () => {} }));
    expect(tip).toContain("Dates are estimates. When in doubt, throw it out.");
    expect(`${note.title} ${note.body}`).not.toMatch(/expire|unknown|safe|spoil|bad/i);
    const meal = MEALS.find((m) => note.title.endsWith(m.name))!;
    expect(meal.ingredients.some((i) => /chicken thigh/i.test(i.name))).toBe(true);
    expect(note.url).toMatch(/^\/today\?swap=(lunch|dinner)$/);
  });
  it("says nothing when the food was eaten, frozen, already planned, disliked, or past its date", () => {
    const { s, key } = withChicken();
    const chicken = s.stock![key];
    expect(smartReminder({ ...s, stock: { ...s.stock, [key]: { ...chicken, qty: 0 } } }, at(2))).toBeNull();
    expect(smartReminder({ ...s, stock: {} }, at(2))).toBeNull();
    expect(smartReminder(s, at(8))).toBeNull();
    expect(smartReminder({ ...s, foodDislikes: ["chicken"] }, at(2))).toBeNull();
    const thigh = MEALS.find((m) => m.slot === "dinner" && m.ingredients.some((i) => i.name === "Boneless skinless chicken thigh"))!;
    expect(smartReminder(putMeal(s, at(2), "dinner", thigh.id), at(2))).toBeNull();
    const frozen = smartReminder({ ...s, stock: { ...s.stock, [key]: { ...chicken, frozenOn: at(1) } } }, at(2));
    expect(frozen?.body ?? "").not.toMatch(/may need using soon/);
  });
});

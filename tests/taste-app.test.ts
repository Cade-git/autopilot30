/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReadyState } from "@/components/layout/AppScreen";
import { MealSheet } from "@/components/meals/MealSheet";
import { TasteButtons } from "@/components/meals/TasteButtons";
import { ThirtyDayPlan } from "@/components/meals/ThirtyDayPlan";
import { ToastProvider } from "@/components/ui/Toast";
import { STORAGE_KEY } from "@/lib/config";
import { MEALS } from "@/lib/data/library";
import { weekIndexFor } from "@/lib/groceries";
import { groceryItems, keepTicks, setEaten, toggleGroceryItem } from "@/lib/kitchen";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { AppProvider, useApp } from "@/lib/store";
import { toEntries } from "@/lib/sync";
import { nextOpenWeek, replanForTaste } from "@/lib/tastePlan";
import type { AppState } from "@/lib/types";
import { person, START } from "./foodState";

/** Thumbs together with what the app does now: ticks that go when more is needed, food that is cooked, recipes in a sheet. */

const ticks = (s: AppState) => Object.keys(s.groceryChecks).filter((key) => s.groceryChecks[key]).sort();
const tickWeek = (s: AppState, week: number) => groceryItems(s, week, START).reduce((next, row) => toggleGroceryItem(next, week, row.key, START), s);
const dislikeComing = (s: AppState, from: number) => [...new Set(s.plan.filter((d) => weekIndexFor(d.dayNumber) >= from).flatMap((d) => d.meals.map((m) => m.mealId)))].slice(0, 20);

describe("weeks that stay", () => {
  it("a week they shopped for stays, also when a change took its only tick", () => {
    const base = person();
    const { key } = groceryItems(base, 1, START).find((row) => row.food.qty > 0)!;
    const one = toggleGroceryItem(base, 1, key, START);
    expect(nextOpenWeek(one, START)).toBe(2);
    // Much bigger plates that week, so what was bought is not enough any more.
    const bigger = keepTicks(one, { ...one, plan: one.plan.map((d) => (weekIndexFor(d.dayNumber) === 1 ? { ...d, meals: d.meals.map((m) => ({ ...m, portion: 9 })) } : d)) }, START);
    expect(ticks(bigger)).toEqual([]);
    expect(nextOpenWeek(bigger, START)).toBe(2);
    const next = replanForTaste({ ...bigger, taste: { up: [], down: dislikeComing(bigger, 1) }, tasteWaiting: true }, START);
    const meals = (state: AppState) => state.plan.map((d) => d.meals.map((m) => m.mealId));
    expect(meals(next).slice(0, 14)).toEqual(meals(bigger).slice(0, 14));
    expect(meals(next).slice(14)).not.toEqual(meals(bigger).slice(14));
    // Taken back, nothing was bought, and the week is open again.
    expect(nextOpenWeek(toggleGroceryItem(one, 1, key, START), START)).toBe(1);
  });

  it("a plate that is in the fridge stays on the plan", () => {
    const base = person();
    const cook = base.plan.find((d) => d.dayNumber > 7 && d.meals.some((m) => m.slot === "dinner" && m.batchRole === "cook"))!;
    const s = setEaten(base, cook.date, "dinner", true);
    const lunch = (state: AppState) => state.plan[cook.dayNumber].meals.find((m) => m.slot === "lunch")!;
    const next = replanForTaste({ ...s, taste: { up: [], down: [lunch(s).mealId] }, tasteWaiting: true }, START);
    expect(lunch(next)).toEqual(lunch(s));
    expect(lunch(next).batchRole).toBe("leftover");
  });
});

describe("in the app", () => {
  let app: ReturnType<typeof useApp>;
  let root: Root | null = null;
  const USER = "11111111-1111-4111-8111-111111111111";
  function Probe() {
    app = useApp();
    return null;
  }
  async function open(state: AppState, more: Parameters<typeof createElement>[2] = null) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, sync: { user: USER, rev: 4, saved: toEntries(state) } }));
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      if (path.includes("/api/access")) return Response.json({ paid: true, user: USER, email: "a@example.com", consented: true, currentConsent: true });
      if (path.includes("/api/sync")) return Response.json({ rev: 5, entries: (JSON.parse(String(init?.body)) as { changes: object }).changes });
      if (path.includes("/api/library")) return new Response(null, { status: 204 });
      return Response.json({});
    }));
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root!.render(createElement(AppProvider, null, createElement(ToastProvider, null, createElement(Probe), more))));
    await wait(1_500);
  }
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const press = (words: string) => act(async () => {
    [...document.querySelectorAll("button")].find((b) => b.textContent === words || b.getAttribute("aria-label")?.startsWith(words))!.click();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
    vi.setSystemTime(new Date(`${START}T12:00:00`));
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  afterEach(async () => {
    await act(async () => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("a thumb plans the coming weeks again a moment later, and no tick is lost", async () => {
    const s = tickWeek(person(), 0);
    await open(s);
    for (const id of dislikeComing(s, 1)) await act(async () => void expect(app.voteMeal(id, -1)).toBe(true));
    expect(app.state!.plan).toEqual(s.plan);
    await wait(1_500);
    expect(app.state!.tasteWaiting).toBeUndefined();
    expect(app.state!.plan.slice(0, 7)).toEqual(s.plan.slice(0, 7));
    expect(app.state!.plan.slice(7)).not.toEqual(s.plan.slice(7));
    expect(ticks(app.state!)).toEqual(ticks(s));
    expect(app.state!.stock).toEqual(s.stock);
  });

  it("a thumb from just before the app was closed counts when it opens", async () => {
    const s = person();
    await open({ ...s, taste: { up: [], down: dislikeComing(s, 1) }, tasteWaiting: true });
    expect(app.state!.tasteWaiting).toBeUndefined();
    expect(app.state!.plan.slice(7)).not.toEqual(s.plan.slice(7));
  });

  it("the answer is inside a recipe's sheet, with Undo, and not in a notice behind it", async () => {
    const meal = MEALS[0];
    const nothing = () => {};
    await open(person(), createElement(MealSheet, { meal, fitsDiet: true, eater: { dislikes: [], diet: "everything" as const }, onUse: nothing, onClose: nothing }));
    // Under the thumbs is the sheet's main button, so the answer has to come out from behind it.
    const shown = vi.fn();
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, how) { shown(this.textContent, how); });
    await press("More like this");
    const sheet = document.querySelector("dialog")!;
    expect(shown.mock.calls).toEqual([[expect.stringContaining("More like this from next week."), expect.objectContaining({ block: "nearest" })]]);
    expect(sheet.textContent).toContain("More like this from next week.");
    expect(document.querySelector(".toast-lane")!.textContent).toBe("");
    expect(app.state!.taste).toEqual({ up: [meal.id], down: [] });
    await press("Undo");
    expect(app.state!.taste).toEqual({ up: [], down: [] });
    expect(sheet.textContent).not.toContain("from next week");
  });

  it("on the plan, a recipe of their own has no thumbs, and keeps Swap in the row with the heart", async () => {
    const [mine] = normalizeCustomRecipes([{
      id: "cr-chili-0001", title: "My chili", slot: "dinner", servings: 2, prepMinutes: 20, calories: 500, proteinG: 35, carbs: 40, fat: 18, fiber: 5, source: "manual", portionMultiplier: 1,
      ingredients: [{ name: "Ground beef", qty: 1, unit: "lb", aisle: "meat_deli" }], steps: ["Cook."], createdAt: `${START}T00:00:00Z`, updatedAt: `${START}T00:00:00Z`,
    }]);
    const base = { ...person(), customRecipes: [mine] };
    const s = { ...base, plan: base.plan.map((d) => (d.date === START ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { slot: m.slot, mealId: mine.id, originalMealId: mine.id, swapCount: 0, eaten: false } : m)) } : d)) };
    await open(s, createElement(ThirtyDayPlan, { state: s as ReadyState }));
    const swaps = [...document.querySelectorAll("button")].filter((b) => b.textContent === " Swap Meal");
    const rows = swaps.map((b) => [!!b.parentElement!.querySelector('[aria-label^="Your taste"]'), b.className.includes("min-[375px]:w-auto")]);
    expect(rows.filter(([thumbs]) => !thumbs)).toEqual([[false, true]]);
    expect(rows.filter(([thumbs]) => thumbs).length).toBeGreaterThan(1);
    expect(rows.every(([thumbs, inRow]) => thumbs !== inRow)).toBe(true);
  });

  it("on a card a thumbs down offers the swap in a notice", async () => {
    const swap = vi.fn();
    await open(person(), createElement(TasteButtons, { mealId: MEALS[0].id, name: MEALS[0].name, onSwap: swap }));
    await press("Less like this");
    expect(document.querySelector(".toast-lane")!.textContent).toContain("Less like this from next week.");
    await press("Swap this one");
    expect(swap).toHaveBeenCalledOnce();
  });
});

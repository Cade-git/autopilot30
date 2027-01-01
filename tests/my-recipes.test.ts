/** @vitest-environment happy-dom */
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The address as Next gives it out. A push lands at once, and the next draw shows that page. */
const address = vi.hoisted(() => ({ path: "/meals", go: (path: string) => { address.path = path; window.history.pushState(null, "", path); } }));
vi.mock("next/navigation", () => ({ usePathname: () => address.path, useRouter: () => ({ push: address.go }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/layout/AppScreen", async () => {
  const { useApp } = await import("@/lib/store");
  return { AppScreen: ({ children }: { children: (state: unknown) => ReactNode }) => { const { state } = useApp(); return state ? children(state) : null; } };
});

import ImportPage from "@/app/meals/import/page";
import type { ReadyState } from "@/components/layout/AppScreen";
import { MyRecipes } from "@/components/meals/MyRecipes";
import { RecipeReview, type UnsavedReview } from "@/components/meals/RecipeImportReview";
import MealsPage from "@/components/screens/Meals";
import { ToastProvider } from "@/components/ui/Toast";
import { STORAGE_KEY } from "@/lib/config";
import { addDays } from "@/lib/dates";
import { setEaten } from "@/lib/kitchen";
import { emptyRecipeDraft, normalizeCustomRecipes, type CustomRecipe } from "@/lib/logic/customRecipes";
import { getMeal } from "@/lib/plan";
import { AppProvider, useApp } from "@/lib/store";
import type { AppState, MealSlot } from "@/lib/types";
import { person, START } from "./foodState";

let app: ReturnType<typeof useApp>;
let root: Root;
let scrolledTo: string[];

const chili: CustomRecipe = normalizeCustomRecipes([{
  id: "cr-00000001", title: "Grandma chili", slot: "dinner", servings: 4, prepMinutes: 30, calories: 520, proteinG: 40, carbs: 40, fat: 15, fiber: 9,
  ingredients: [{ name: "Ground beef", qty: 2, unit: "lb", aisle: "meat_deli" }], steps: ["Simmer."], source: "paste", portionMultiplier: 1,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
}])[0];

const settle = (ms = 500) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function open(state: AppState, screen: () => ReactNode) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, access: "none" }));
  function Page() {
    app = useApp();
    return app.state ? screen() : null;
  }
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(createElement(AppProvider, null, createElement(ToastProvider, null, createElement(Page)))));
  await settle(1_500);
}
const recipesScreen = () => createElement(MyRecipes, { state: app.state as ReadyState });
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name);
async function tap(name: string) {
  const found = button(name);
  if (!found) throw new Error(`No button "${name}" in: ${document.body.textContent}`);
  await act(async () => found.click());
  await settle();
}
const sheet = () => document.querySelector("dialog");
const fieldNamed = (name: string) => [...document.querySelectorAll("label")].find((l) => l.textContent === name)!.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")!;
async function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const leave = (field: HTMLElement) => act(async () => void field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
const ingredient = () => document.querySelector<HTMLInputElement>('[aria-label="Ingredient 1"]')!;
const words = () => document.body.textContent ?? "";
const eatenAt = (slot: MealSlot) => setEaten(person(), START, slot, true);
const mealAt = (slot: MealSlot) => app.state!.plan[0].meals.find((m) => m.slot === slot)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  vi.setSystemTime(new Date(`${START}T12:00:00`));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
  // Never reports anything, so only the first cards are drawn.
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  scrolledTo = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) { scrolledTo.push(this.id); });
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/meals");
  address.path = "/meals";
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("My Recipes", () => {
  it("puts a deleted recipe back on the days it was on", async () => {
    await open(person(), recipesScreen);
    await act(async () => {
      await app.saveCustomRecipe(chili, { plan: false });
      for (const n of [1, 3]) app.placeMeal(addDays(START, n), chili.id);
    });
    await settle();
    const { plan, stock } = app.state!;
    await act(async () => document.getElementById(`recipe-${chili.id}-delete`)!.click());
    await settle();
    expect(app.state!.plan.some((d) => d.meals.some((m) => m.mealId === chili.id))).toBe(false);
    await tap("Undo");
    expect(app.state!.customRecipes.map((r) => r.id)).toEqual([chili.id]);
    expect(app.state!.plan).toEqual(plan);
    expect(app.state!.stock).toEqual(stock);
  });

  it("offers to go on with a changed recipe that was closed, and says nothing about an unchanged one", async () => {
    await open(person(), recipesScreen);
    await tap("Type it in");
    await tap("Start a blank recipe");
    await tap("Close");
    expect(words()).not.toContain("Recipe not saved.");

    await tap("Start a blank recipe");
    await type(fieldNamed("Title"), "Sunday stew");
    await type(ingredient(), "Carrots");
    await act(async () => sheet()!.click()); // the dim strip above the sheet
    await settle();
    expect(sheet()).toBeNull();
    expect(words()).toContain("Recipe not saved.");
    await tap("Keep editing");
    expect(fieldNamed("Title").value).toBe("Sunday stew");
    expect(ingredient().value).toBe("Carrots");

    await tap("Close");
    await tap("Start a blank recipe");
    expect(fieldNamed("Title").value).toBe("");
  });

  it("goes on with a closed recipe after another view of Meals was opened", async () => {
    window.history.replaceState(null, "", "/meals?tab=recipes");
    await open(person(), () => createElement(MealsPage));
    await tap("Type it in");
    await tap("Start a blank recipe");
    await type(fieldNamed("Title"), "Sunday stew");
    await tap("Close");
    await tap("Meal Library");
    await tap("Keep editing");
    expect(fieldNamed("Title").value).toBe("Sunday stew");
    expect(window.location.search).toBe("?tab=recipes");
    // Opened once: coming back to My Recipes later does not bring it up again.
    await tap("Close");
    await tap("Meal Library");
    await tap("My Recipes");
    expect(sheet()).toBeNull();
  });

  it("goes on with an imported recipe on its page, and in My Recipes once that page was left", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(
      url.includes("ai-status") ? { link: { enabled: true }, photo: { enabled: false, remainingToday: 0, dailyLimit: 0 } } : { recipe: { ...chili, id: undefined, missingInfo: [] } },
    )));
    address.go("/meals/import");
    await open(person(), () => (address.path === "/today" ? null : createElement(address.path === "/meals" ? MealsPage : ImportPage)));
    const draw = () => act(async () => app.toggleStepsDone(START));
    await type(document.querySelector<HTMLInputElement>('input[type="url"]')!, "https://example.com/chili");
    await act(async () => document.querySelector("form")!.requestSubmit());
    await settle();
    await type(fieldNamed("Title"), "My chili");
    await tap("Close");
    await tap("Keep editing");
    expect(address.path).toBe("/meals/import");
    expect(fieldNamed("Title").value).toBe("My chili");

    await tap("Close");
    address.go("/today");
    await draw();
    await tap("Keep editing");
    expect(address.path).toBe("/meals");
    await draw();
    expect(fieldNamed("Title").value).toBe("My chili");
  });

  it("brings the recipe that was just saved into view, once the sheet has closed", async () => {
    await open(person(), recipesScreen);
    for (const title of ["One", "Two"]) {
      await tap("Type it in");
      await tap("Start a blank recipe");
      await type(fieldNamed("Title"), title);
      await type(ingredient(), "Carrots");
      scrolledTo = [];
      await tap("Save recipe");
      const saved = app.state!.customRecipes.find((r) => r.title === title)!;
      expect(scrolledTo).toEqual([`recipe-${saved.id}`]);
    }
  });

  it("empties the paste box once that recipe is saved, and not when another one is edited", async () => {
    await open({ ...person(), customRecipes: [chili] }, recipesScreen);
    const box = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label^="Paste the recipe"]')!;
    await tap("Paste text");
    await type(box(), "Bean soup\nServes 4\n2 cans black beans\nSimmer for ten minutes.");
    await act(async () => document.getElementById(`recipe-${chili.id}-edit`)!.click());
    await tap("Save recipe");
    await tap("Paste text");
    expect(box().value).toContain("Bean soup");
    await tap("Read recipe text");
    await tap("Save recipe");
    expect(app.state!.customRecipes.map((r) => r.title)).toContain("Bean soup");
    await tap("Paste text");
    expect(box().value).toBe("");
  });

  it("leaves a meal that was already eaten today alone", async () => {
    await open({ ...eatenAt("dinner"), customRecipes: [chili] }, recipesScreen);
    const before = mealAt("dinner");
    await act(async () => document.getElementById(`recipe-${chili.id}-today`)!.click());
    await settle();
    expect(mealAt("dinner")).toEqual(before);
    expect(words()).toContain("You already ate today's dinner.");
  });
});

describe("Review recipe", () => {
  it("does not save an empty number, and says why once the field is left", async () => {
    await open(person(), () => createElement(RecipeReview, { state: app.state as ReadyState, draft: chili, note: "", source: "paste", onClose: () => {}, onSave: async () => {} }));
    for (const name of ["Calories", "Servings it makes"]) {
      const field = fieldNamed(name);
      const was = field.value;
      expect(button("Save recipe")!.disabled).toBe(false);
      await type(field, "");
      expect(button("Save recipe")!.disabled).toBe(true);
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(words()).not.toContain("Add a number to save.");
      await leave(field);
      expect(document.getElementById(field.getAttribute("aria-describedby")!)!.textContent).toBe("Add a number to save.");
      await type(field, "0");
      await leave(field);
      expect(button("Save recipe")!.disabled).toBe(true);
      expect(words()).toContain(name === "Calories" ? "Enter 20 or more to save." : "Enter 0.25 or more to save.");
      await type(field, was);
      expect(words()).not.toContain("to save.");
      expect(field.getAttribute("aria-invalid")).toBeNull();
    }
  });

  it("asks for the servings again when a guessed recipe is opened again", async () => {
    const draft = { ...emptyRecipeDraft("dinner"), title: "Big pot", servings: 1, calories: 1600, servingsEstimated: true };
    let unsaved: UnsavedReview | undefined;
    const review = (kept?: UnsavedReview) => createElement(RecipeReview, { key: String(!!kept), state: app.state as ReadyState, draft, note: "", source: "paste", kept, onClose: (form) => { unsaved = form; }, onSave: async () => {} });
    await open(person(), () => review(unsaved));
    await type(fieldNamed("Title"), "Bigger pot");
    await tap("Close");
    await act(async () => app.toggleStepsDone(START)); // draws the page again, with what was kept
    expect(fieldNamed("Title").value).toBe("Bigger pot");
    expect(words()).toContain("Servings weren't listed.");
    await type(fieldNamed("Servings it makes"), "4");
    expect(fieldNamed("Calories").value).toBe("400");
  });
});

describe("Meal Library", () => {
  const cards = () => [...document.querySelectorAll<HTMLElement>(".library-card")];
  beforeEach(() => window.history.replaceState(null, "", "/meals?tab=library"));

  it("draws a dozen cards with the tap and leaves the rest for after it", async () => {
    await open(person(), () => createElement(MealsPage));
    expect(cards()).toHaveLength(12);
  });

  it("leaves a meal that was already eaten today alone", async () => {
    await open(eatenAt("dinner"), () => createElement(MealsPage));
    const before = mealAt("dinner");
    const planned = getMeal(before.mealId).name;
    const other = cards().find((card) => card.textContent!.includes("Dinner") && !card.textContent!.includes(planned))!;
    await act(async () => other.querySelector("button")!.click());
    await tap("Use for today");
    expect(mealAt("dinner")).toEqual(before);
    expect(words()).toContain("You already ate today's dinner.");
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { removeRecipe } from "@/lib/composePlan";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, buildPersonalizedPlan, rebuildFuturePlan, rebuildUpcomingPlan, recipePlanOf } from "@/lib/demoPlan";
import { computeDayMacros } from "@/lib/logic";
import { normalizeCustomRecipes, normalizeDraft, type CustomRecipe } from "@/lib/logic/customRecipes";
import { foodKey } from "@/lib/logic/groceryMerge";
import { readIngredientLine } from "@/lib/logic/ingredientLine";
import { plain, readRecipePage } from "@/lib/logic/recipePage";
import { fitRecipes, recipesForPlan } from "@/lib/logic/recipePlan";
import { getMeal, setCustomMeals } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { isAppState } from "@/lib/storage/validate";
import type { AppState, DietPreference, MealSlot, UserProfile } from "@/lib/types";

const START = "2026-12-28";
const TODAY = addDays(START, 2);
const PROFILE = {
  id: "u", sex: "female", age: 45, heightCm: 165, startWeightKg: 84, goalWeightKg: 72, activityLevel: "light", pace: "steady",
  mealsPerDay: 3, dietPreference: "everything", dailyStepTarget: 7000, startDate: START, createdAt: `${START}T00:00:00Z`, units: "imperial",
} as UserProfile;
const TARGETS = calcTargets(PROFILE);

const recipe = (n: number, extra: Partial<CustomRecipe> = {}): CustomRecipe =>
  normalizeCustomRecipes([{
    id: `cr-0000000${n}`, title: `Recipe ${n}`, slot: "dinner", servings: 4, prepMinutes: 20, calories: 620, proteinG: 44, carbs: 40, fat: 15, fiber: 6,
    ingredients: [{ name: "rice", qty: 2, unit: "cup", aisle: "pantry_frozen" }], steps: ["Cook it."], source: "website", portionMultiplier: 1,
    createdAt: `2026-12-01T00:00:0${n}.000Z`, updatedAt: "2026-12-01T00:00:00Z", ...extra,
  }])[0];

/** Day 3 of a plan made only from these dinners. */
function living(recipes: CustomRecipe[]): AppState {
  const customRecipes = fitRecipes(recipes, TARGETS);
  const { plan } = buildPersonalizedPlan(PROFILE, { customRecipes, recipePlan: { mode: "only" } });
  setCustomMeals(customRecipes);
  return { ...emptyState(), access: "paid", planId: "p", profile: PROFILE, targets: TARGETS, plan, customRecipes, recipePlanMode: "only", cycleStartDate: START };
}
const eat = (state: AppState, date: string, slot: MealSlot): AppState =>
  ({ ...state, plan: state.plan.map((d) => (d.date === date ? { ...d, meals: d.meals.map((m) => (m.slot === slot ? { ...m, eaten: true } : m)) } : d)) });
const dinners = (state: AppState, from = 0, to = 7) => state.plan.slice(from, to).map((d) => d.meals.find((m) => m.slot === "dinner")!.mealId);
const mostInAWeek = (state: AppState) => Math.max(...[0, 7, 14, 21].flatMap((w) => {
  const ids = dinners(state, w, w + 7).filter((id) => id.startsWith("cr-"));
  return ids.map((id) => ids.filter((x) => x === id).length);
}));

describe("bugs found in review", () => {
  afterEach(() => setCustomMeals([]));

  it("stays fast on a page built to be slow", () => {
    const start = performance.now();
    for (const page of ["<scriptx>".repeat(200_000) + "</script>", "<script ".repeat(200_000), "<script>".repeat(200_000), "<script></scriptx>".repeat(100_000)]) {
      readRecipePage(page, { url: "https://a.example/", siteName: "A" });
    }
    expect(performance.now() - start).toBeLessThan(3000);
  });
  it("reads a page with letters that grow when their case changes", () => {
    const data = { "@type": "Recipe", name: "İçli köfte", recipeIngredient: ["1-1/2 cups flour", "1,500 g potatoes"], recipeInstructions: ["Mix.", "Cook."], recipeYield: "4" };
    const page = `<title>${"İ".repeat(40)}</title><script type="application/ld+json">${JSON.stringify(data)}</script>`;
    const found = readRecipePage(page, { url: "https://a.example/", siteName: "A" });
    expect(found?.ingredients.map((i) => [i.name, i.qty, i.unit])).toEqual([["flour", 1.5, "cup"], ["potatoes", 1500, "g"]]);
    expect(plain("a &constructor; b &toString; c &amp; d")).toBe("a &constructor; b &toString; c & d");
  });
  it.each([["1-1/2 cups flour", 1.5], ["1 and 1/2 cups flour", 1.5], ["1 1/2 cups flour", 1.5], ["1,500 g potatoes", 1500], ["1,5 kg potatoes", 1.5], ["0,125 l milk", 0.125], ["2-3 carrots", 2], ["1/2 cup rice", 0.5], ["2½ cups rice", 2.5]])("reads the amount in %s", (line, amount) => {
    expect(readIngredientLine(line)?.quantity).toBe(amount);
  });
  it("keeps large gram amounts", () => {
    expect(normalizeDraft({ title: "Stew", ingredients: [{ name: "potatoes", qty: 1500, unit: "g" }] }).ingredients[0].qty).toBe(1500);
  });

  const allowed = (food: string, diet: DietPreference, dislikes: string[] = []) =>
    recipesForPlan([recipe(1, { ingredients: [{ name: food, qty: 1, unit: "lb", aisle: "meat_deli" }] })], diet, dislikes).length === 1;
  it("never plans meat or fish for vegetarians, in the plural either", () => {
    for (const food of ["Italian sausages", "steaks", "prawns", "pancetta", "meatballs", "halibut", "clams", "chicken thighs", "anchovies", "short ribs", "ham"]) expect([food, allowed(food, "vegetarian")]).toEqual([food, false]);
    for (const food of ["celery ribs", "hamburger buns", "oyster mushrooms", "vegan sausages", "chickpeas", "tofu", "graham crackers"]) expect([food, allowed(food, "vegetarian")]).toEqual([food, true]);
  });
  it("never plans pork for people who avoid it", () => {
    for (const food of ["sausages", "hams", "pancetta", "pork chops"]) expect([food, allowed(food, "everything", ["pork"])]).toEqual([food, false]);
    for (const food of ["chicken sausages", "turkey bacon", "ground beef"]) expect([food, allowed(food, "everything", ["pork"])]).toEqual([food, true]);
  });
  it("leaves out foods the person avoids under their other names", () => {
    for (const [food, avoid] of [["all-purpose flour", "gluten"], ["spaghetti", "gluten"], ["flour tortillas", "gluten"], ["prawns", "fish_seafood"], ["prawns", "Fish"], ["hazelnuts", "nuts"], ["almonds", "nuts"], ["heavy cream", "dairy"], ["cayenne", "spicy"], ["shiitake", "Mushrooms"]]) {
      expect([food, avoid, allowed(food, "everything", [avoid])]).toEqual([food, avoid, false]);
    }
    for (const [food, avoid] of [["almond flour", "gluten"], ["rice noodles", "gluten"], ["coconut cream", "dairy"], ["black beans", "nuts"]]) expect([food, avoid, allowed(food, "everything", [avoid])]).toEqual([food, avoid, true]);
  });

  it("keeps the name and numbers of a deleted recipe on days already lived", () => {
    const before = eat(living([recipe(1), recipe(2), recipe(3), recipe(4)]), START, "dinner");
    const id = dinners(before)[0];
    const macros = computeDayMacros(before.plan[0], TARGETS.calorieTarget);
    const after = removeRecipe(before, id, TODAY);
    setCustomMeals(after.customRecipes, after.pastRecipes);
    expect(after.customRecipes.some((r) => r.id === id)).toBe(false);
    expect(after.plan.filter((d) => d.date >= TODAY).some((d) => d.meals.some((m) => m.mealId === id))).toBe(false);
    expect(getMeal(id).name).not.toBe("Saved recipe");
    expect(computeDayMacros(after.plan[0], TARGETS.calorieTarget)).toEqual(macros);
    // And after closing and opening the app.
    const saved = JSON.parse(JSON.stringify(after)) as AppState;
    expect(isAppState(saved)).toBe(true);
    setCustomMeals([]);
    hydrateState(saved);
    expect(getMeal(id).calories).not.toBe(450);
  });
  it("forgets a deleted recipe that no day shows", () => {
    const state = { ...living([recipe(1)]), plan: buildPersonalizedPlan(PROFILE, {}).plan };
    expect(removeRecipe(state, "cr-00000001", TODAY).pastRecipes).toEqual([]);
  });

  it("puts a pinned dinner on another day when today's dinner is eaten", () => {
    const state = { ...eat({ ...living([]), customRecipes: [recipe(1, { pinned: true })] }, TODAY, "dinner"), recipePlanMode: "mix" as const };
    for (let turn = 0; turn < 7; turn++) {
      const made = rebuildUpcomingPlan(state, TODAY, PROFILE, { recipePlan: { ...recipePlanOf(state, TODAY), turn } }) as AppState;
      expect(dinners(made, 3, 7)).toContain("cr-00000001");
    }
  });
  it("never goes over twice a week after rebuilds, hearts and quiz edits", () => {
    let state = living([recipe(1), recipe(2), recipe(3)]);
    for (let turn = 1; turn < 5; turn++) {
      state = rebuildUpcomingPlan(state, TODAY, PROFILE, { recipePlan: { ...recipePlanOf(state, TODAY), turn } }) as AppState;
      expect(mostInAWeek(state)).toBeLessThanOrEqual(2);
      const hearted = rebuildFuturePlan(state, TODAY, { favoriteMealIds: ["m01"] });
      expect(hearted.plan.slice(0, 3)).toEqual(state.plan.slice(0, 3));
      expect(mostInAWeek(hearted)).toBeLessThanOrEqual(2);
      expect(mostInAWeek(applyLocalQuiz(state, PROFILE, TODAY, true) as AppState)).toBeLessThanOrEqual(2);
    }
  });
  it("keeps what was eaten today when the quiz is edited", () => {
    const state = eat(living([recipe(1), recipe(2)]), TODAY, "breakfast");
    const made = applyLocalQuiz(state, { ...PROFILE, activityLevel: "very" }, TODAY, true) as AppState;
    expect(made.plan[2].meals[0]).toEqual(state.plan[2].meals[0]);
  });
  it("keeps changed calories and approved check-ins when only the week is rebuilt", () => {
    const targets = { ...TARGETS, calorieTarget: TARGETS.calorieTarget - 100 };
    const state = { ...living([recipe(1)]), targets };
    expect((rebuildUpcomingPlan(state, TODAY, PROFILE) as AppState).targets).toEqual(targets);
    expect((rebuildUpcomingPlan(state, TODAY, { ...PROFILE, activityLevel: "very" }) as AppState).targets).toEqual(calcTargets({ ...PROFILE, activityLevel: "very" }));
  });

  it("tells peppers from pepper", () => {
    expect(["3 large peppers".slice(2), "peppers", "Pepper", "ground black pepper", "red bell peppers"].map(foodKey)).toEqual(["bell pepper", "bell pepper", "black pepper", "black pepper", "red bell pepper"]);
  });
});

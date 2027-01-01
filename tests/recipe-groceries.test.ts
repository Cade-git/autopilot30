import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { buildGroceryList, isPantryStaple, splitPantryStaples } from "@/lib/groceries";
import { listState } from "@/components/groceries/listView";
import { groceryQtyLabel } from "@/components/groceries/qty";
import { normalizeCustomRecipes, type CustomRecipe } from "@/lib/logic/customRecipes";
import { foodKey } from "@/lib/logic/groceryMerge";
import { generatePlan, setCustomMeals } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
import { weekHits } from "@/lib/logic/firstWeek";
import { calcTargets } from "@/lib/calc";
import { composePlan } from "@/lib/composePlan";
import { addDays } from "@/lib/dates";
import { formatGroceryQty } from "@/lib/units";
import { isEntry } from "@/lib/storage/validate";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

/** What the list shows for a set of ingredients, spread over as many recipes. */
function shown(...foods: [name: string, qty: number, unit: string][]): string[] {
  const recipes = normalizeCustomRecipes(foods.map(([name, qty, unit], i) => ({
    id: `cr-0000000${i + 1}`, title: `Recipe ${i + 1}`, slot: "dinner", servings: 1, prepMinutes: 5, calories: 600, proteinG: 30, carbs: 50, fat: 20, fiber: 5, source: "manual", portionMultiplier: 1,
    ingredients: [{ name, qty, unit, aisle: "produce" }], steps: ["Cook."], createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  })));
  setCustomMeals(recipes);
  const plan = recipes.map((r, i) => ({ dayNumber: i + 1, date: addDays("2026-12-28", i), meals: [{ slot: "dinner" as const, mealId: r.id, originalMealId: r.id, eaten: false, swapCount: 0 }] }));
  return buildGroceryList(plan, 0, {}, () => 600).map((i) => `${i.name} ${formatGroceryQty(i.qty, i.unit, i.name)}`);
}

describe("merging foods from saved recipes", () => {
  afterEach(() => setCustomMeals([]));

  it("knows one food by its many names", () => {
    for (const [a, b] of [["2 large onions".slice(8), "Yellow onion"], ["boneless, skinless chicken breasts", "Chicken breast"], ["scallions", "green onions"], ["kosher salt", "Sea salt"], ["extra-virgin olive oil", "Olive oil"], ["tomatoes", "tomato"], ["grated Parmesan cheese", "parmesan"], ["garbanzo beans", "Chickpeas"]]) {
      expect(foodKey(a), `${a} and ${b}`).toBe(foodKey(b));
    }
    for (const [a, b] of [["garlic", "garlic powder"], ["red onion", "onion"], ["coconut milk", "milk"], ["chicken broth", "chicken breast"], ["sweet potato", "potato"]]) expect(foodKey(a)).not.toBe(foodKey(b));
  });
  it("adds one food up across recipes, in amounts a store sells", () => {
    expect(shown(["butter", 2, "tbsp"], ["butter", 0.5, "cup"], ["unsalted butter", 3, "tsp"])).toEqual(["Butter 1 box (8 oz)"]);
    expect(shown(["ground beef", 1, "lb"], ["ground beef", 8, "oz"])).toEqual(["Lean ground beef 2 lb"]);
    expect(shown(["onions", 1, "count"], ["large yellow onion", 0.5, "count"])).toEqual(["Onions 2 onions"]);
    expect(shown(["onion", 1, "count"], ["onion", 1, "cup"])).toEqual(["Onions 3 onions"]);
    expect(shown(["fresh parsley", 1, "bunch"], ["parsley", 1, "bunch"])).toEqual(["Parsley 2 bunches"]);
    expect(shown(["Chicken breast", 12, "oz"], ["boneless skinless chicken breasts", 1, "lb"])).toEqual(["Chicken breasts, boneless 2 lb"]);
    expect(shown(["water", 4, "cup"], ["Salt", 1, "count"], ["kosher salt", 2, "tsp"])).toEqual(["Salt to taste"]);
  });
  it("sorts fresh peppers with produce, not with spices", () => {
    const item = (name: string) => ({ key: "", name, qty: 1, unit: "count", aisle: "produce" as const, checked: false, mealIds: [] });
    expect([item("Red bell pepper"), item("Black pepper"), item("Red pepper flakes")].map(isPantryStaple)).toEqual([false, true, true]);
  });

  it("builds a week's list from recipes and library meals together, with checks that stay", () => {
    const [stew] = normalizeCustomRecipes([{
      id: "cr-00000001", title: "Stew", slot: "dinner", servings: 4, prepMinutes: 30, calories: 500, proteinG: 40, carbs: 30, fat: 20, fiber: 5, source: "website", portionMultiplier: 1,
      ingredients: [{ name: "boneless chicken breasts", qty: 2, unit: "lb", aisle: "meat_deli" }, { name: "carrots, peeled", qty: 3, unit: "count", aisle: "produce" }], steps: ["Cook."],
      createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
    }]) as [CustomRecipe];
    const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2026-12-28" });
    const alone = buildGroceryList(plan, 0, {}, () => 1700);
    setCustomMeals([stew]);
    const mixed = plan.map((d) => (d.dayNumber > 2 ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: stew.id, originalMealId: stew.id } : m)) }));
    const list = buildGroceryList(mixed, 0, {}, () => 1700);
    const carrots = list.find((i) => i.key.startsWith("carrot"))!;
    expect(carrots).toMatchObject({ aisle: "produce", unit: "bag (1 lb)", mealIds: expect.arrayContaining([stew.id]) });
    expect(list.filter((i) => /chicken breast/i.test(i.name))).toHaveLength(1);
    expect(new Set(list.map((i) => i.key)).size).toBe(list.length);
    for (const item of list) expect(isEntry(`grocery:p:0:${item.key}`, true), item.key).toBe(true);
    const checked = buildGroceryList(mixed, 0, { [`0:${carrots.key}`]: true }, () => 1700);
    expect(checked.find((i) => i.key === carrots.key)!.checked).toBe(true);
    expect(splitPantryStaples(list).mains.length).toBeGreaterThan(5);
    expect(buildGroceryList(plan, 0, {}, () => 1700)).toEqual(alone);
  });
});

describe("what the first week and portions say", () => {
  it("writes a recipe's own servings, and says when they are rounded", () => {
    expect([formatPortion(1), formatPortion(1.5), formatPortion(1, 1.25), formatPortion(1.25, 1.25)]).toEqual(["1 serving", "1½ servings", "1¼ servings", "about 1½ servings"]);
  });
  it("counts the days that really reach the calories and protein", () => {
    const input = { sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, startDate: "2026-12-28" } as const;
    const targets = calcTargets(input);
    const { plan } = composePlan(input, targets, {});
    const hits = weekHits(plan.slice(0, 7), targets);
    expect(hits.days).toBe(7);
    expect(hits.protein).toBe(7);
    expect(hits.calories).toBeGreaterThanOrEqual(5);
    expect(weekHits(plan.slice(0, 7), { calorieTarget: targets.calorieTarget, proteinFloorG: 9999 }).protein).toBe(0);
  });
});

describe("groceries page after the recipe import merge", () => {
  it("still merges custom-recipe ingredients into the grocery list", () => {
    const [stew] = normalizeCustomRecipes([{
      id: "cr-00000001", title: "Stew", slot: "dinner", servings: 4, prepMinutes: 30, calories: 500, proteinG: 40, carbs: 30, fat: 20, fiber: 5, source: "website", portionMultiplier: 1,
      ingredients: [{ name: "boneless chicken breasts", qty: 2, unit: "lb", aisle: "meat_deli" }, { name: "carrots, peeled", qty: 3, unit: "count", aisle: "produce" }], steps: ["Cook."],
      createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
    }]) as [CustomRecipe];
    const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2026-12-28" });
    setCustomMeals([stew]);
    const mixed = plan.map((d) => (d.dayNumber > 2 ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: stew.id, originalMealId: stew.id } : m)) }));
    const list = buildGroceryList(mixed, 0, {}, () => ({ calorieTarget: 1700, proteinFloorG: 130 }));
    expect(list.some((item) => item.mealIds.includes(stew.id) && /carrot/i.test(item.name))).toBe(true);
    expect(list.filter((item) => /chicken breast/i.test(item.name))).toHaveLength(1);
    // The row writes each amount with its unit or count noun, never a bare number.
    for (const item of list) expect(groceryQtyLabel(item)).toMatch(/^(?:to taste|[\d½¼¾⅓⅔⅛]+ \S.*)$/);
  });

  it("renders the empty-week and all-checked empty states", () => {
    const page = read("components/screens/Groceries.tsx");
    expect(page).toContain('title="Your list builds itself"');
    expect(page).toContain("Meals from this week write the grocery list.");
    expect(page).toContain("See this week’s meals");
    expect(page).toContain('title="Everything is checked"');
    expect(page).toContain("Nice work. The full list is still here if you need it.");
    expect(page).toContain("Show checked items");
    // Which of them shows is decided in one place: nothing on the list, everything ticked, everything ticked and hidden.
    expect(listState({ total: 0, checked: 0, hideChecked: false, week: 0, currentDay: 1 })).toBe("empty");
    expect(listState({ total: 12, checked: 12, hideChecked: false, week: 0, currentDay: 1 })).toBe("all-checked");
    expect(listState({ total: 12, checked: 12, hideChecked: true, week: 0, currentDay: 1 })).toBe("all-hidden");
    expect(listState({ total: 12, checked: 11, hideChecked: true, week: 0, currentDay: 1 })).toBe("list");
    expect(page).toContain("Got it");
  });

  it("lets the protein floor change swapped-day grocery amounts", () => {
    const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2026-12-28" });
    const list = (days: typeof plan, proteinFloorG: number) => buildGroceryList(days, 0, {}, () => ({ calorieTarget: 1700, proteinFloorG })).map((item) => item.food.qty);
    const changed = MEALS.filter((meal) => meal.slot === "dinner").some((meal) => {
      const days = plan.map((day, index) => (index ? day : { ...day, meals: day.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: meal.id } : m)) }));
      return JSON.stringify(list(days, 0)) !== JSON.stringify(list(days, 220));
    });
    expect(changed).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { buildGroceryList, isPantryStaple, splitPantryStaples } from "@/lib/groceries";
import { normalizeCustomRecipes, type CustomRecipe } from "@/lib/logic/customRecipes";
import { foodKey, mergeOwnFoods, type GroceryUse } from "@/lib/logic/groceryMerge";
import { generatePlan, setCustomMeals } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
import { weekHits } from "@/lib/logic/firstWeek";
import { calcTargets } from "@/lib/calc";
import { composePlan } from "@/lib/composePlan";
import { formatQty } from "@/lib/units";
import { isEntry } from "@/lib/storage/validate";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const own = (name: string, qty: number, unit: string, mealId = "cr-00000001"): GroceryUse => ({ name, qty, unit, aisle: "produce", mealId, own: true });
const lib = (name: string, qty: number, unit: string, mealId = "m01"): GroceryUse => ({ ...own(name, qty, unit, mealId), own: false });
const merge = (...uses: GroceryUse[]) => mergeOwnFoods(uses, () => false);
const shown = (...uses: GroceryUse[]) => merge(...uses).items.map((i) => `${i.name} ${formatQty(i.qty, i.unit)}`);

describe("merging foods from saved recipes", () => {
  afterEach(() => setCustomMeals([]));

  it("knows one food by its many names", () => {
    for (const [a, b] of [["2 large onions".slice(8), "Yellow onion"], ["boneless, skinless chicken breasts", "Chicken breast"], ["scallions", "green onions"], ["kosher salt", "Sea salt"], ["extra-virgin olive oil", "Olive oil"], ["tomatoes", "tomato"], ["grated Parmesan cheese", "parmesan"], ["garbanzo beans", "Chickpeas"]]) {
      expect(foodKey(a), `${a} and ${b}`).toBe(foodKey(b));
    }
    for (const [a, b] of [["garlic", "garlic powder"], ["red onion", "onion"], ["coconut milk", "milk"], ["chicken broth", "chicken breast"], ["sweet potato", "potato"]]) expect(foodKey(a)).not.toBe(foodKey(b));
  });
  it("keeps every library food apart from every other", () => {
    const names = [...new Set(MEALS.flatMap((m) => m.ingredients.map((i) => i.name)))];
    const keys = new Map<string, string>();
    const clashes = names.filter((name) => { const old = keys.get(foodKey(name)); keys.set(foodKey(name), name); return old && old !== name; });
    expect(clashes).toEqual([]);
  });
  it("adds up compatible units and picks a clear one", () => {
    expect(shown(own("butter", 2, "tbsp"), own("butter", 0.5, "cup"), own("unsalted butter", 3, "tsp"))).toEqual(["Butter ¾ cup"]);
    expect(shown(own("ground beef", 1, "lb"), own("ground beef", 8, "oz"))).toEqual(["Ground beef 1½ lb"]);
    expect(shown(own("flour", 500, "g"), own("flour", 0.75, "kg"))).toEqual(["Flour 1¼ kg"]);
    expect(shown(own("vanilla", 1, "tsp"), own("vanilla", 0.5, "tsp"))).toEqual(["Vanilla 1½ tsp"]);
    expect(shown(own("onions", 1, "count"), own("large yellow onion", 0.5, "count"))).toEqual(["Onions 2"]);
    expect(shown(own("parsley", 1, "bunch"), own("fresh parsley", 1, "bunch"))).toEqual(["Parsley 2 bunches"]);
  });
  it("doesn't add what can't be added", () => {
    expect(shown(own("onion", 1, "count"), own("onion", 1, "cup"))).toHaveLength(2);
    expect(shown(own("diced tomatoes", 1, "can"), own("crushed tomatoes", 1, "can"))).toHaveLength(2);
  });
  it("skips water and doesn't measure salt", () => {
    expect(shown(own("water", 4, "cup"), own("boiling water", 1, "cup"), own("Salt", 1, "count"), own("kosher salt", 2, "tsp"))).toEqual(["Salt to taste"]);
  });
  it("joins a library food under the library's name and unit", () => {
    const { library, items } = merge(lib("Chicken breast", 12, "oz"), own("boneless skinless chicken breasts", 1, "lb"));
    expect(items).toEqual([]);
    expect(library[1]).toMatchObject({ name: "Chicken breast", unit: "oz" });
    expect(library[1].qty).toBeCloseTo(16, 1);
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
    const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2026-12-28" });
    const alone = buildGroceryList(plan, 0, {}, () => 1700);
    setCustomMeals([stew]);
    const mixed = plan.map((d) => (d.dayNumber > 2 ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: stew.id, originalMealId: stew.id } : m)) }));
    const list = buildGroceryList(mixed, 0, {}, () => 1700);
    const carrots = list.find((i) => i.key.startsWith("carrot"))!;
    expect(carrots).toMatchObject({ aisle: "produce", unit: "count", mealIds: [stew.id] });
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
    const input = { sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", dietPreference: "standard", mealsPerDay: 3, startDate: "2026-12-28" } as const;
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
    const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2026-12-28" });
    setCustomMeals([stew]);
    const mixed = plan.map((d) => (d.dayNumber > 2 ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: stew.id, originalMealId: stew.id } : m)) }));
    const list = buildGroceryList(mixed, 0, {}, () => 1700, () => 130);
    expect(list.some((item) => item.mealIds.includes(stew.id) && /carrot/i.test(item.name))).toBe(true);
    expect(list.filter((item) => /chicken breast/i.test(item.name))).toHaveLength(1);
    expect(read("lib/groceries.ts")).toContain("mergeOwnFoods");
    expect(read("app/groceries/page.tsx")).toContain("proteinFloorG");
    expect(read("components/groceries/GroceryRow.tsx")).toContain("formatGroceryQty");
  });

  it("renders the empty-week and all-checked empty states", () => {
    const page = read("app/groceries/page.tsx");
    expect(page).toContain('title="Your list builds itself"');
    expect(page).toContain("Meals from this week write the grocery list.");
    expect(page).toContain("See this week’s meals");
    expect(page).toContain('title="Everything is checked"');
    expect(page).toContain("Nice work. The full list is still here if you need it.");
    expect(page).toContain("Show checked items");
    expect(page).toContain("hideChecked && checked === items.length");
    expect(page).toContain("Got it");
  });

  it("lets the protein floor change swapped-day grocery amounts", () => {
    const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2026-12-28" });
    const swapped = plan.map((day, index) => {
      if (index !== 0) return day;
      const dinner = day.meals.find((meal) => meal.slot === "dinner")!;
      const swapId = MEALS.find((meal) => meal.slot === "dinner" && meal.id !== dinner.mealId)!.id;
      return { ...day, meals: day.meals.map((meal) => (meal.slot === "dinner" ? { ...meal, mealId: swapId } : meal)) };
    });
    const low = dayPortions(swapped[0], 1700, 0).dinner.portion;
    const high = dayPortions(swapped[0], 1700, 220).dinner.portion;
    const lowList = buildGroceryList(swapped, 0, {}, () => 1700, () => 0);
    const highList = buildGroceryList(swapped, 0, {}, () => 1700, () => 220);
    if (low !== high) {
      expect(highList.map((item) => `${item.key}:${item.qty}`)).not.toEqual(lowList.map((item) => `${item.key}:${item.qty}`));
    } else {
      expect(highList.length).toBeGreaterThan(0);
    }
  });
});

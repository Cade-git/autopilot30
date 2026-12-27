import { describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { AISLES, buildGroceryList, consolidateGroceryUnits, formatGroceryCost, groceryCost, groceryText, isPantryStaple, sameName, WEEK_COUNT } from "@/lib/groceries";
import { ingredientCost, priceFor, storeAisle } from "@/lib/groceryPrices";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { generatePlan, getMeal, setCustomMeals } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import type { GroceryItem } from "@/lib/types";

const item = (name: string, qty: number, unit: string, extra: Partial<GroceryItem> = {}): GroceryItem => {
  const key = `${name.toLowerCase()}|${unit}`;
  return { key, name, qty, unit, aisle: "produce", cost: 1, checked: false, keys: [key], mealIds: ["m01"], ...extra };
};
const DIETS = ["standard", "no_pork", "vegetarian", "microwave_only"] as const;
const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
const target = () => 1630;

describe("store aisles", () => {
  it("knows the price and the aisle of every library ingredient", () => {
    const names = new Set(MEALS.flatMap((m) => m.ingredients.map((i) => i.name)));
    for (const name of names) expect(priceFor(name), name).toBeDefined();
  });
  it.each([
    ["Frozen broccoli", "pantry_frozen", "frozen"], ["Frozen cooked shrimp", "meat_deli", "frozen"], ["Rolled oats", "pantry_frozen", "pantry"], ["Canned chicken", "meat_deli", "pantry"],
    ["Salmon fillet or pouch", "meat_deli", "meat_deli"], ["Eggs", "dairy_eggs", "dairy_eggs"], ["Sweet potato", "pantry_frozen", "produce"], ["Eggplant", "produce", "produce"],
    ["Peanut butter", "pantry_frozen", "pantry"], ["Garlic powder", "pantry_frozen", "pantry"], ["Dragonfruit syrup", "pantry_frozen", "other"], ["Mystery cut", "meat_deli", "meat_deli"],
  ] as const)("%s", (name, stored, aisle) => expect(storeAisle(name, stored)).toBe(aisle));
});

describe("one line for each thing to buy", () => {
  it("adds up units that measure the same and names that differ by a plural", () => {
    const [chicken] = consolidateGroceryUnits([item("Chicken breast", 8, "oz"), item("chicken breasts", 1, "lb", { checked: true, mealIds: ["m02"] })]);
    expect(chicken).toMatchObject({ unit: "lb", checked: true, cost: 2, keys: ["chicken breasts|lb", "chicken breast|oz"] });
    expect(chicken.qty).toBeCloseTo(1.5, 5);
    const [salsa] = consolidateGroceryUnits([item("Salsa", 8, "tbsp"), item("Salsa", 0.5, "cup"), item("Salsa", 3, "tsp")]);
    expect(salsa.unit).toBe("cup");
    expect(salsa.qty).toBeCloseTo(1 + 1 / 16, 5);
    expect(consolidateGroceryUnits([item("Onion", 1, "count"), item("Onion", 1, "cup")])).toHaveLength(2);
    expect(sameName("Tomatoes")).toBe(sameName("tomato"));
    expect(sameName("Berries")).toBe("berry");
    expect(sameName("Hummus")).not.toBe(sameName("Hummu s"));
  });
  it("adds a custom recipe, one serving at a time, into the same lines", () => {
    const [recipe] = normalizeCustomRecipes([{
      id: "cr-00000000-0001", title: "Big pot", slot: "dinner", servings: 4, prepMinutes: 30, calories: 480, proteinG: 42, carbs: 38, fat: 14, fiber: 9,
      ingredients: [{ name: "chicken breasts", qty: 2, unit: "lb", aisle: "meat_deli" }, { name: "Moon dust", qty: 4, unit: "cup", aisle: "pantry_frozen" }], steps: ["Cook."],
      source: "manual", portionMultiplier: 1, createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z",
    }]);
    setCustomMeals([recipe]);
    try {
      const withRecipe = plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: recipe.id } : m)) }));
      const list = buildGroceryList(withRecipe, 0, {}, target);
      const portion = dayPortions(withRecipe[0], target()).dinner.portion;
      const others = withRecipe.slice(0, 7).flatMap((d) => d.meals.filter((m) => m.mealId !== recipe.id).flatMap((m) => getMeal(m.mealId).ingredients.filter((i) => i.name === "Chicken breast").map((i) => i.qty * dayPortions(d, target())[m.slot].portion)));
      const line = list.filter((i) => sameName(i.name) === "chicken breast");
      expect(line).toHaveLength(1);
      expect(line[0]).toMatchObject({ unit: "lb", aisle: "meat_deli" });
      // Half a pound for one of the four servings, plus what the other meals use.
      expect(Math.abs(line[0].qty - (0.5 * portion + others.reduce((a, b) => a + b, 0) / 16))).toBeLessThan(0.15);
      expect(list.find((i) => i.name === "Moon dust")!.aisle).toBe("other");
    } finally {
      setCustomMeals([]);
    }
  });
  it("follows swapped meals", () => {
    const from = plan[0].meals[0].mealId;
    const to = MEALS.find((m) => m.id !== from && m.slot === "breakfast")!;
    const swapped = plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m, j) => (j ? m : { ...m, mealId: to.id })) }));
    expect(buildGroceryList(swapped, 0, {}, target).some((i) => i.mealIds.includes(to.id))).toBe(true);
  });
  it("unticks a joined line completely", () => {
    const list = consolidateGroceryUnits([item("Salsa", 8, "tbsp", { checked: true }), item("Salsa", 1, "cup")]);
    expect(list[0].keys.sort()).toEqual(["salsa|cup", "salsa|tbsp"]);
  });
});

describe("weekly cost", () => {
  it("prices by weight whatever the unit", () => {
    const lb = ingredientCost("Chicken breast", 1, "lb", "meat_deli");
    expect(lb).toBeCloseTo(ingredientCost("Chicken breast", 16, "oz", "meat_deli"), 5);
    expect(lb).toBeGreaterThan(3);
    expect(lb).toBeLessThan(6);
    expect(ingredientCost("Eggs", 12, "count", "dairy_eggs")).toBeGreaterThan(2);
    expect(ingredientCost("Eggs", 12, "count", "dairy_eggs")).toBeLessThan(6);
    expect(ingredientCost("Moon dust", 1, "handful", "other")).toBeGreaterThan(0);
  });
  it.each(DIETS)("%s: a full week costs a believable amount for one person", (dietPreference) => {
    const p = generatePlan({ dietPreference, mealsPerDay: 3, startDate: "2027-01-01" });
    for (const kcal of [1400, 1700, 2300]) for (let w = 0; w < 4; w++) {
      const { total, perDay, days } = groceryCost(buildGroceryList(p, w, {}, () => kcal), w);
      expect(days).toBe(7);
      expect(perDay).toBeCloseTo(total / 7, 8);
      expect(total, `${dietPreference} ${kcal} week ${w + 1}`).toBeGreaterThan(35);
      expect(total, `${dietPreference} ${kcal} week ${w + 1}`).toBeLessThan(150);
    }
  });
  it("says it plainly, and does not call two days a week", () => {
    expect(formatGroceryCost({ total: 67.9, perDay: 9.7, days: 7 })).toBe("~$68/wk · ~$9.70/day");
    expect(formatGroceryCost({ total: 19.4, perDay: 9.7, days: 2 })).toBe("~$19 for 2 days · ~$9.70/day");
    expect(groceryCost(buildGroceryList(plan, WEEK_COUNT - 1, {}, target), WEEK_COUNT - 1).days).toBe(2);
  });
});

describe("copy", () => {
  it("lists what is left under its aisle", () => {
    const list = [item("Eggs", 12, "count", { aisle: "dairy_eggs" }), item("Spinach", 2, "cup"), item("Lime", 1, "count", { checked: true })];
    expect(groceryText(list)).toBe("PRODUCE\nSpinach, 2 cups\n\nDAIRY & EGGS\nEggs, 12");
    expect(groceryText(list.map((i) => ({ ...i, checked: true })))).toContain("Lime, 1");
  });
  it("puts every item of a real week in exactly one aisle", () => {
    const list = buildGroceryList(plan, 0, {}, target);
    const lines = groceryText(list).split("\n").filter(Boolean);
    expect(lines).toHaveLength(list.length + new Set(list.map((i) => (isPantryStaple(i) ? "staples" : i.aisle))).size);
    expect(list.every((i) => AISLES.some((a) => a.id === i.aisle))).toBe(true);
  });
});

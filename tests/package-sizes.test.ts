import { describe, expect, it } from "vitest";
import { groceryQtyLabel, groceryQtyParts, groceryShareText } from "@/components/groceries/qty";
import { MEALS } from "@/lib/data/library";
import { foodAmount, isStapleName, storeAmount, STORE_FOODS } from "@/lib/logic/storeFoods";
import type { Aisle } from "@/lib/types";

const buy = (name: string, qty: number, unit: string, aisle: Aisle = "pantry_frozen", metric = false) => {
  const food = foodAmount({ name, qty, unit, aisle });
  const amount = storeAmount(food, metric);
  return groceryQtyLabel({ name: food.name, ...amount });
};

describe("package sizes on the grocery list", () => {
  it("says how many packages, and what it says on each", () => {
    expect(buy("Plain nonfat Greek yogurt", 20, "oz")).toBe("1 tub (32 oz)");
    expect(buy("Plain nonfat Greek yogurt", 50, "oz")).toBe("2 tubs (32 oz each)");
    expect(buy("Liquid egg whites", 40, "oz")).toBe("3 cartons (16 oz each)");
    expect(buy("Dry pasta", 20, "oz")).toBe("2 boxes (1 lb each)");
    expect(buy("White rice, uncooked", 1, "lb")).toBe("1 bag (2 lb)");
    expect(buy("Canned crushed tomatoes", 1, "can")).toBe("1 can (28 oz)");
  });

  it("leaves alone what is weighed, counted or poured", () => {
    expect(buy("Chicken breasts, boneless", 24, "oz", "meat_deli")).toBe("1½ lb");
    expect(buy("Onions", 2, "count", "produce")).toBe("2 onions");
    expect(buy("2% milk", 2, "cup", "dairy_eggs")).toBe("½ gallon");
    expect(buy("English muffins", 2, "count")).toBe("1 pack of 6");
  });

  it("never prints a size bigger than the food the app counts on", () => {
    const grams = (label: string) => { const [, n, unit] = /^([\d.]+) (oz|lb)$/.exec(label)!; return Number(n) * (unit === "lb" ? 453.6 : 28.35); };
    // Beans and tuna are packed in water, which is on the label and not on the plate.
    const drained = new Set(["kidney bean", "black bean", "white bean", "chickpea", "tuna"]);
    for (const { key, size } of STORE_FOODS) {
      if (!size.label) continue;
      const share = size.g / grams(size.label);
      expect(share, key).toBeGreaterThan(drained.has(key) ? 0.55 : 0.95);
      expect(share, key).toBeLessThan(1.05);
    }
  });

  it("sells spices by the jar, whoever wrote the recipe, and keeps their place on the list", () => {
    expect(buy("Ground cumin", 3, "tsp")).toBe("1 jar");
    expect(buy("Smoked paprika", 2, "tbsp")).toBe("1 jar");
    expect(buy("Curry powder", 10, "g", "pantry_frozen", true)).not.toMatch(/tsp|tbsp/);
    expect(foodAmount({ name: "Ground cumin", qty: 1, unit: "tsp", aisle: "pantry_frozen" }).key).toBe("cumin|ml");
  });

  it("asks for no food of the library in kitchen spoons or cups", () => {
    for (const i of MEALS.flatMap((m) => m.ingredients)) {
      const food = foodAmount(i);
      const { unit, qty } = storeAmount(food);
      expect(unit, i.name).not.toMatch(/^(?:tsp|tbsp|cup|ml|g)$/);
      expect(qty, i.name).toBeGreaterThan(0);
      if (!isStapleName(i.name)) expect(unit, i.name).not.toBe("oz");
    }
  });

  it("splits the amount in two short lines for a narrow phone", () => {
    expect(groceryQtyParts({ name: "Yogurt", qty: 2, unit: "tub (32 oz)" })).toEqual({ amount: "2 tubs", size: "32 oz each" });
    expect(groceryQtyParts({ name: "Onions", qty: 2, unit: "count" })).toEqual({ amount: "2 onions", size: null });
    expect(groceryShareText([{ label: "Dairy", items: [{ name: "Yogurt", qty: 2, unit: "tub (32 oz)" }] }])).toBe("Dairy\n- Yogurt: 2 tubs (32 oz each)");
  });
});

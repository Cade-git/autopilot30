import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/foods/search/route";
import { MEALS, mealPhotoSrc } from "@/lib/data/meals";
import { searchCuratedFoods } from "@/lib/data/foods";
import { clearFoodSearchCache, searchFoods } from "@/lib/foods/search";
import { dedupeFoods, foodQueryScore, formatServingSize, normalizeOffFood, normalizeUsdaFood } from "@/lib/foods/normalize";
import { computeEatenMacros } from "@/lib/logic";
import { generatePlan } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";

describe("curated meals m57–m68", () => {
  it("adds 12 meals with integer macros, ingredients, and photos", () => {
    const extra = MEALS.filter((m) => Number(m.id.slice(1)) >= 57);
    expect(extra.map((m) => m.id)).toEqual(["m57", "m58", "m59", "m60", "m61", "m62", "m63", "m64", "m65", "m66", "m67", "m68"]);
    expect(new Set(extra.map((m) => m.slot)).size).toBeGreaterThanOrEqual(3);
    for (const meal of extra) {
      for (const key of ["calories", "proteinG", "carbs", "fat", "fiber"] as const) {
        expect(Number.isInteger(meal[key]), `${meal.id} ${key}`).toBe(true);
      }
      expect(meal.ingredients.length).toBeGreaterThan(0);
      expect(meal.ingredients.every((i) => i.name && i.qty > 0 && i.unit && i.aisle)).toBe(true);
      expect(mealPhotoSrc(meal.id)).toBe(`/meals/${meal.id}.webp`);
    }
    expect(extra.some((m) => m.tags.includes("vegetarian") && !m.ingredients.some((i) => /milk|yogurt|cheese|egg/i.test(i.name)))).toBe(true);
    expect(extra.some((m) => m.tags.includes("no_cook"))).toBe(true);
  });
});

describe("food search normalization", () => {
  it("normalizes USDA and Open Food Facts payloads", () => {
    expect(normalizeUsdaFood({
      fdcId: 1,
      description: "Chicken breast",
      servingSize: 100,
      servingSizeUnit: "g",
      foodNutrients: [
        { nutrientId: 1008, nutrientNumber: "208", value: 165 },
        { nutrientNumber: "203", value: 31 },
        { nutrientId: 1005, value: 0 },
        { nutrientNumber: "204", value: 3.6 },
        { nutrientId: 1079, value: 0 },
      ],
    })).toMatchObject({ name: "Chicken breast", calories: 165, proteinG: 31, fat: 4, source: "usda" });

    expect(normalizeOffFood({
      code: "123",
      product_name: "Greek Yogurt",
      brands: "Fage, Total",
      serving_size: "170 g",
      nutriments: { "energy-kcal_serving": 90, proteins_serving: 16, carbohydrates_serving: 6, fat_serving: 0, fiber_serving: 0 },
    })).toMatchObject({ name: "Greek Yogurt", brand: "Fage", calories: 90, proteinG: 16, source: "off" });
  });

  it("formats USDA and OFF serving sizes to at most 1 clean decimal", () => {
    expect(formatServingSize("0.8999999761581421 g")).toBe("0.9 g");
    expect(formatServingSize("100.0 g")).toBe("100 g");
    expect(normalizeUsdaFood({
      fdcId: 2,
      description: "Olive oil",
      servingSize: 0.8999999761581421,
      servingSizeUnit: "g",
      foodNutrients: [{ nutrientId: 1008, value: 884 }],
    })?.servingSize).toBe("0.9 g");
    expect(normalizeOffFood({
      code: "9",
      product_name: "Sparkling water",
      serving_size: "100.0 g",
      nutriments: { "energy-kcal_100g": 1, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 },
    })?.servingSize).toBe("100 g");
  });

  it("dedupes hits and keeps curated fallbacks for common queries", () => {
    expect(searchCuratedFoods("banana").some((f) => f.name === "Banana")).toBe(true);
    expect(dedupeFoods([
      { id: "1", name: "Banana", brand: "", servingSize: "1", calories: 105, proteinG: 1, carbs: 27, fat: 0, fiber: 3, source: "curated" },
      { id: "2", name: "Banana", brand: "", servingSize: "1", calories: 105, proteinG: 1, carbs: 27, fat: 0, fiber: 3, source: "usda" },
    ])).toHaveLength(1);
    expect(foodQueryScore({ id: "x", name: "Fromage Blanc", brand: "Jaouda", servingSize: "100 g", calories: 81, proteinG: 7, carbs: 6, fat: 12, fiber: 0, source: "off" }, "banana")).toBe(-1);
    expect(dedupeFoods([
      { id: "off", name: "Fromage Blanc", brand: "", servingSize: "100 g", calories: 81, proteinG: 7, carbs: 6, fat: 12, fiber: 0, source: "off" },
      { id: "c", name: "Banana", brand: "", servingSize: "1 medium", calories: 105, proteinG: 1, carbs: 27, fat: 0, fiber: 3, source: "curated" },
    ], 18, "banana").map((f) => f.name)).toEqual(["Banana"]);
  });

  it("caches search results and still returns curated foods when remotes fail", async () => {
    clearFoodSearchCache();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const first = await searchFoods("banana");
    const second = await searchFoods("banana");
    expect(first.some((f) => f.name === "Banana")).toBe(true);
    expect(second).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("serves GET /api/foods/search", async () => {
    clearFoodSearchCache();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const res = await GET(new Request("http://site.test/api/foods/search?q=banana"));
    expect(res.status).toBe(200);
    // Both food databases are down here, so nobody may keep this answer for a day.
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=60");
    const json = await res.json() as { foods: { name: string }[] };
    expect(json.foods.some((f) => /banana/i.test(f.name))).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("quick-logged foods", () => {
  it("adds logged food macros to Today's eaten totals", () => {
    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    const extra = [{
      id: "log-1", name: "Banana", servingSize: "1 medium", multiplier: 1,
      calories: 105, proteinG: 1, carbs: 27, fat: 0, fiber: 3, source: "curated",
    }];
    const eaten = computeEatenMacros(day, 1630, extra);
    expect(eaten.calories).toBe(105);
    expect(eaten.proteinG).toBe(1);
    const state = { ...emptyState(), logs: { "2027-01-01": { date: "2027-01-01", stepsDone: false, extraFoods: extra } } };
    expect(isAppState({ ...state, profile: null })).toBe(true);
  });
});

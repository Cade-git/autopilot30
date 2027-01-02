import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/foods/search/route";
import { MEALS, mealPhotoSrc } from "@/lib/data/meals";
import { searchCuratedFoods } from "@/lib/data/foods";
import { mealSearchText } from "@/lib/logic/foodPrefs";
import { clearFoodSearchCache, searchFoods } from "@/lib/foods/search";
import { dedupeFoods, foodQueryScore, formatServingSize, normalizeOffFood, normalizeUsdaFood } from "@/lib/foods/normalize";
import { computeEatenMacros } from "@/lib/logic";
import { generatePlan, getMeal } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";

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
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=86400, stale-while-revalidate=604800");
    const json = await res.json() as { foods: { name: string }[] };
    expect(json.foods.some((f) => /banana/i.test(f.name))).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("library meal photos in search", () => {
  it("uses a thumb for library meals and leaves custom recipes on the emoji fallback", () => {
    const meal = MEALS.find((row) => row.id === "el001")!;
    expect(mealPhotoSrc(meal.id)).toBe("/meals/thumbs/el001.webp");
    expect(mealPhotoSrc(meal.id, "full")).toBe("/meals/el001.webp");
    expect(mealPhotoSrc("my-recipe")).toBeNull();
  });

  it("names el220 for chicken, with no turkey left in search text", () => {
    const meal = getMeal("el220");
    expect(meal.name).toBe("Chicken and Cheese Roll-Ups");
    expect(meal.protein).toBe("chicken");
    expect(meal.tags.join(" ")).not.toMatch(/turkey/i);
    expect(mealSearchText(meal)).not.toMatch(/turkey/i);
    expect(mealSearchText(meal)).toContain("chicken");
  });
});

describe("quick-logged foods", () => {
  it("adds logged food macros to Today's eaten totals", () => {
    const [day] = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" });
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

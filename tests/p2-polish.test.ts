import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/foods/search/route";
import { searchCuratedFoods } from "@/lib/data/foods";
import { clearFoodSearchCache, searchFoods } from "@/lib/foods/search";
import { formatServingSize, normalizeOffFood, normalizeUnitCode, normalizeUsdaFood } from "@/lib/foods/normalize";
import {
  ESTIMATED_MACROS_NOTE,
  estimateRecipeMacros,
  parseIngredientLine,
  parseRecipeMetadataLine,
  parseRecipeText,
} from "@/lib/logic/customRecipes";
import {
  DEFAULT_PUSH_PREFERENCES,
  PUSH_PREFS_STORAGE_KEY,
  mergePushPreferences,
  readLocalPushPreferences,
  writeLocalPushPreferences,
  type PrefsStorage,
} from "@/lib/logic/pushSchedule";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function memoryStorage(initial: Record<string, string> = {}): PrefsStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearFoodSearchCache();
});

describe("reminder time persistence", () => {
  it("writes and hydrates reminder times from localStorage without falling back to 07:30", () => {
    const storage = memoryStorage();
    const saved = writeLocalPushPreferences({ ...DEFAULT_PUSH_PREFERENCES, morningTime: "08:15" }, storage);
    expect(saved.morningTime).toBe("08:15");
    expect(storage.data[PUSH_PREFS_STORAGE_KEY]).toContain("08:15");
    expect(readLocalPushPreferences(storage)?.morningTime).toBe("08:15");
  });

  it("does not let default remote preferences overwrite a saved local time", () => {
    const local = { ...DEFAULT_PUSH_PREFERENCES, morningTime: "08:15" };
    expect(mergePushPreferences(local, DEFAULT_PUSH_PREFERENCES).morningTime).toBe("08:15");
    expect(mergePushPreferences(local, { ...DEFAULT_PUSH_PREFERENCES, morningTime: "09:00" }).morningTime).toBe("09:00");
  });

  it("persists time inputs on change and blur and hydrates from localStorage on mount", () => {
    const ui = read("components/settings/PushNotifications.tsx");
    expect(ui).toContain("readLocalPushPreferences");
    expect(ui).toContain("writeLocalPushPreferences");
    expect(read("components/settings/PushChoices.tsx")).toContain("onBlur");
    expect(ui).toContain("/api/push/preferences");
    expect(ui).toContain("mergePushPreferences");
  });
});

describe("branded food search and OFF mapping", () => {
  it("maps Search-a-licious hits and never copies product images", () => {
    const hit = normalizeOffFood({
      code: "3017620422003",
      product_name: "Nutella",
      product_name_en: "Nutella",
      brands: ["xx:nutella"],
      serving_size: "15 g",
      image_url: "https://images.openfoodfacts.org/nutella.jpg",
      nutriments: {
        "energy-kcal_100g": 539,
        proteins_100g: 6.3,
        carbohydrates_100g: 57.5,
        fat_100g: 30.9,
        fiber_100g: 0,
      },
    });
    expect(hit).toMatchObject({ name: "Nutella", brand: "nutella", source: "off", calories: 539 });
    expect(hit).not.toHaveProperty("image_url");
    expect(JSON.stringify(hit)).not.toMatch(/openfoodfacts\.org\/.*jpg|image_url|image_front/i);
  });

  it("keeps curated branded foods when USDA is rate-limited and OFF is used", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("nal.usda.gov")) {
        return new Response(JSON.stringify({ error: { code: "OVER_RATE_LIMIT" } }), { status: 429 });
      }
      if (url.includes("search.openfoodfacts.org/search")) {
        expect(url).toContain("q=cheerios");
        expect(url).toContain("page_size=10");
        expect((init?.headers as Record<string, string>)["User-Agent"]).toBe("EasyLean/1.0 (support@easylean.app)");
        return new Response(JSON.stringify({
          hits: [{
            code: "1",
            product_name: "Cheerios",
            brands: ["General Mills"],
            nutriments: { "energy-kcal_100g": 357, proteins_100g: 12, carbohydrates_100g: 74, fat_100g: 6, fiber_100g: 10 },
          }],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const hits = await searchFoods("cheerios");
    expect(hits.some((food) => /cheerios/i.test(food.name))).toBe(true);
    expect(hits.every((food) => !("image_url" in food))).toBe(true);
  });

  it("returns curated matches for common branded queries even when remotes fail", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    for (const query of ["nutella", "cheerios", "chocolate", "pizza", "greek yogurt", "peanut butter", "protein shake", "oats", "eggs", "banana", "chicken breast", "salmon", "rice", "avocado"]) {
      clearFoodSearchCache();
      const hits = await searchFoods(query);
      expect(hits.length, query).toBeGreaterThan(0);
      expect(searchCuratedFoods(query).length, query).toBeGreaterThan(0);
    }
    const res = await GET(new Request("http://site.test/api/foods/search?q=nutella"));
    const json = await res.json() as { foods: { name: string }[] };
    expect(json.foods.some((food) => /nutella/i.test(food.name))).toBe(true);
  });

  it("keeps barcode lookups on the Open Food Facts product API and shows ODbL attribution", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v2/product/")) {
        return new Response(JSON.stringify({
          product: {
            code: "3017620422003",
            product_name: "Nutella",
            brands: "Ferrero",
            nutriments: { "energy-kcal_100g": 539, proteins_100g: 6, carbohydrates_100g: 58, fat_100g: 31 },
          },
        }), { status: 200 });
      }
      if (url.includes("nal.usda.gov")) return new Response("{}", { status: 429 });
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const hits = await searchFoods("3017620422003");
    expect(hits.some((food) => food.source === "off" && /nutella/i.test(food.name))).toBe(true);
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/api/v2/product/3017620422003.json"))).toBe(true);
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("search.openfoodfacts.org"))).toBe(false);
    expect(read("components/meals/FoodSearch.tsx")).toContain('https://world.openfoodfacts.org');
    expect(read("components/meals/FoodSearch.tsx")).toContain('hit.source === "off"');
  });
});

describe("USDA and OFF unit normalization", () => {
  it("maps raw unit codes onto short labels", () => {
    expect(normalizeUnitCode("GRM")).toBe("g");
    expect(normalizeUnitCode("MG")).toBe("mg");
    expect(normalizeUnitCode("MLT")).toBe("ml");
    expect(normalizeUnitCode("ONZ")).toBe("oz");
    expect(normalizeUnitCode("LBR")).toBe("lb");
    expect(formatServingSize("113 GRM")).toBe("113 g");
    expect(formatServingSize("56 MG")).toBe("56 mg");
    expect(formatServingSize("240 MLT")).toBe("240 ml");
  });

  it("normalizes USDA servingSizeUnit values in search hits", () => {
    expect(normalizeUsdaFood({
      fdcId: 9,
      description: "Chicken breast",
      servingSize: 113,
      servingSizeUnit: "GRM",
      foodNutrients: [{ nutrientId: 1008, value: 165 }],
    })?.servingSize).toBe("113 g");
    expect(normalizeUsdaFood({
      fdcId: 10,
      description: "Sodium",
      servingSize: 56,
      servingSizeUnit: "MG",
      foodNutrients: [{ nutrientId: 1008, value: 10 }],
    })?.servingSize).toBe("56 mg");
  });
});

describe("recipe paste parser", () => {
  const PASTE = `Turkey skillet
Servings: 2
Serves 4
Yield: 3 servings
Prep: 15 min
Cook time: 20 min

Ingredients
1 lb lean ground turkey
2 cloves garlic
1 tbsp olive oil

Steps
1. Brown the turkey.`;

  it("strips metadata lines and parses pound units", () => {
    expect(parseRecipeMetadataLine("Servings: 2")).toEqual({ servings: 2 });
    expect(parseRecipeMetadataLine("Prep: 15 min")).toEqual({ prepMinutes: 15 });
    expect(parseIngredientLine("1 lb lean ground turkey")).toMatchObject({
      qty: 1,
      unit: "lb",
      name: "lean ground turkey",
    });
    const draft = parseRecipeText(PASTE);
    expect(draft.servings).toBe(3);
    expect(draft.prepMinutes).toBe(35);
    expect(draft.ingredients.some((row) => /servings|prep|cook time|yield/i.test(row.name))).toBe(false);
    expect(draft.ingredients.some((row) => row.unit === "count" && /servings/i.test(row.name))).toBe(false);
    expect(draft.ingredients).toEqual(expect.arrayContaining([
      expect.objectContaining({ qty: 1, unit: "lb", name: "lean ground turkey" }),
    ]));
  });
});

describe("pasted recipe fallback macros", () => {
  it("estimates per-serving macros from recognized ingredients", () => {
    const estimated = estimateRecipeMacros([
      { name: "lean ground turkey", qty: 1, unit: "lb", aisle: "meat_deli" },
    ], 2);
    expect(estimated).not.toBeNull();
    expect(estimated!.calories).toBeGreaterThan(200);
    expect(estimated!.proteinG).toBeGreaterThan(20);

    const draft = parseRecipeText(`Turkey skillet
Servings: 2
1 lb lean ground turkey
1 tbsp olive oil`);
    expect(draft.calories).toBeGreaterThan(100);
    expect(draft.proteinG).toBeGreaterThan(10);
    expect(draft.calories).not.toBe(400);
    expect(ESTIMATED_MACROS_NOTE).toBe("Estimated macros — confirm or adjust before saving");
    expect(read("components/meals/MyRecipes.tsx")).toContain("ESTIMATED_MACROS_NOTE");
    expect(read("app/api/recipes/parse/route.ts")).toContain("ESTIMATED_MACROS_NOTE");
  });
});

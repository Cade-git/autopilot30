import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatEatenSummary, formatMacroPair, formatMealMacroLine, roundMacro } from "@/components/meals/macroFormat";
import { MEAL_PHOTO_IDS, MEALS, mealPhotoSrc } from "@/lib/data/meals";
import { createFilmingState } from "@/lib/demoSeed";
import { isFavoriteMeal, toggleFavoriteMealIds } from "@/lib/logic/favorites";
import { computeDayMacros, computeEatenMacros, scaleMealMacros } from "@/lib/logic";
import { generatePlan, getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const PHOTO_IDS = Array.from({ length: 56 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`);
const MEAL_IDS = Array.from({ length: 68 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`);

describe("meal photos", () => {
  it("ships 56 local WebP photos and registers every photographed meal in MEAL_PHOTO_IDS", () => {
    const files = readdirSync(path.join(root, "public/meals")).filter((name) => name.endsWith(".webp")).sort();
    expect(files).toEqual(PHOTO_IDS.map((id) => `${id}.webp`));
    expect([...MEAL_PHOTO_IDS].sort()).toEqual(PHOTO_IDS);
    expect(MEALS.map((meal) => meal.id)).toEqual(MEAL_IDS);
    for (const id of PHOTO_IDS) {
      expect(existsSync(path.join(root, "public/meals", `${id}.webp`))).toBe(true);
      expect(mealPhotoSrc(id)).toBe(`/meals/${id}.webp`);
    }
    for (const id of ["m57", "m58", "m59", "m60", "m61", "m62", "m63", "m64", "m65", "m66", "m67", "m68"]) {
      expect(mealPhotoSrc(id)).toBeNull();
    }
  });

  it("renders photos from this origin in Dish", () => {
    const dish = read("components/meals/Dish.tsx");
    expect(dish).toContain("object-cover");
    expect(dish).toContain("rounded-2xl");
    expect(dish).toContain("mealPhotoSrc");
    expect(dish).not.toMatch(/https?:\/\//);
  });
});

describe("service worker cache", () => {
  it("bumps the cache name to autopilot30-v5", () => {
    expect(read("public/sw.js")).toContain('const CACHE = "autopilot30-v5"');
    expect(read("public/sw.js")).not.toContain("autopilot30-v4");
  });
});

describe("macro UI rounding", () => {
  it("rounds displayed macros from unrounded helper totals", () => {
    const meal = getMeal("m01");
    const scaled = scaleMealMacros(meal, 1.25);
    expect(scaled.calories).toBe(412.5);
    expect(roundMacro(scaled.calories)).toBe(413);
    expect(formatMealMacroLine(scaled)).toBe(
      `${Math.round(scaled.proteinG)}g P · ${Math.round(scaled.carbs)}g C · ${Math.round(scaled.fat)}g F · ${Math.round(scaled.fiber)}g fiber`,
    );
    expect(formatMealMacroLine(scaleMealMacros(meal, 1))).toBe("28g P · 42g C · 5g F · 5g fiber");

    const [day] = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    const target = 1630;
    const eatenDay = { ...day, meals: day.meals.map((mealPlan, i) => ({ ...mealPlan, eaten: i === 0 })) };
    const eaten = computeEatenMacros(eatenDay, target);
    const planned = computeDayMacros(day, target);
    expect(formatEatenSummary(eaten)).toBe(
      `${Math.round(eaten.calories).toLocaleString("en-US")} kcal · ${Math.round(eaten.proteinG)}g protein`,
    );
    expect(formatMacroPair(eaten.calories, planned.calories, "kcal")).toBe(
      `${Math.round(eaten.calories).toLocaleString("en-US")} / ${Math.round(planned.calories).toLocaleString("en-US")} kcal`,
    );
    const portion = dayPortions(eatenDay, target)[eatenDay.meals[0].slot].portion;
    expect(formatMealMacroLine(scaleMealMacros(getMeal(eatenDay.meals[0].mealId), portion))).toContain("g P ·");
  });

  it("uses Math.round in the Today totals drawer and meal recipe macros", () => {
    expect(read("components/meals/macroFormat.ts")).toContain("Math.round");
    expect(read("components/today/TodayMacros.tsx")).toContain("computeEatenMacros");
    expect(read("components/today/TodayMacros.tsx")).toContain("computeDayMacros");
    expect(read("components/today/TodayMacros.tsx")).toContain("Today&apos;s totals");
    expect(read("components/today/TodayMacros.tsx")).toContain("Auto-calculated");
    expect(read("components/today/TodayMacros.tsx")).toContain("useState(false)");
    expect(read("components/meals/MealDetails.tsx")).toContain("scaleMealMacros");
    expect(read("components/meals/MealDetails.tsx")).toContain("formatMealMacroLine");
    expect(read("components/today/MealCard.tsx")).toContain("portion={size.portion}");
    expect(read("components/meals/MealLibraryCard.tsx")).toContain("<MealDetails meal={meal} />");
  });
});

describe("favorite meals UI", () => {
  it("toggles favorites and filming mode starts with m01, m07, and m21", () => {
    expect(toggleFavoriteMealIds([], "m29")).toEqual(["m29"]);
    expect(toggleFavoriteMealIds(["m29"], "m29")).toEqual([]);
    expect(isFavoriteMeal(["m01", "m07", "m21"], "m01")).toBe(true);
    expect(createFilmingState("2027-01-12").favoriteMealIds).toEqual(["m01", "m07", "m21"]);
  });

  it("wires a 44px heart with aria-pressed and stopPropagation on meal cards", () => {
    const heart = read("components/meals/FavoriteMealButton.tsx");
    expect(heart).toContain("toggleFavoriteMeal");
    expect(heart).toContain("aria-pressed");
    expect(heart).toContain("aria-label");
    expect(heart).toContain("stopPropagation");
    expect(heart).toContain("size-11");
    expect(read("components/today/MealCard.tsx")).toContain("FavoriteMealButton");
    expect(read("components/meals/MealLibraryCard.tsx")).toContain("FavoriteMealButton");
  });

  it("adds a Favorites filter chip and empty state in the meal library", () => {
    expect(read("components/meals/FilterPills.tsx")).toContain("Favorites");
    expect(read("components/meals/FilterPills.tsx")).toContain("flex-wrap");
    expect(read("app/meals/page.tsx")).toContain("filter.favorites");
    expect(read("app/meals/page.tsx")).toContain("No favorites yet");
  });
});

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { Dish } from "@/components/meals/Dish";
import { formatMacroPair, formatMealMacroLine, roundMacro } from "@/components/meals/macroFormat";
import { libraryMeal, setLibrary } from "@/lib/data/library";
import { MEAL_PHOTO_IDS, MEAL_PHOTO_WANTED } from "@/lib/data/mealPhotoIds";
import { MEALS, mealPhotoSrc } from "@/lib/data/meals";
import { createFilmingState } from "@/lib/demoSeed";
import { isFavoriteMeal, toggleFavoriteMealIds } from "@/lib/logic/favorites";
import { computeDayMacros, computeEatenMacros, scaleMealMacros } from "@/lib/logic";
import { generatePlan, getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { bundledLibrary } from "@/lib/server/library";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("meal photos", () => {
  afterEach(() => setLibrary(bundledLibrary()));

  it("shows our photo when there is one and a quiet placeholder when there isn't", () => {
    expect(MEAL_PHOTO_IDS.size).toBe(255);
    for (const id of MEAL_PHOTO_IDS) {
      expect(existsSync(path.join(root, "public/meals", `${id}.webp`)), id).toBe(true);
      expect(existsSync(path.join(root, "public/meals/thumbs", `${id}.webp`)), id).toBe(true);
    }
    // Every library meal has its photo or is on the list of photos we still want. Those never ask for a file.
    expect(MEALS.filter((meal) => !MEAL_PHOTO_IDS.has(meal.id)).map((meal) => meal.id)).toEqual([...MEAL_PHOTO_WANTED]);
    // Every library meal has a photo now, so a meal the photo list does not know stands in for one without a photo.
    const standIn = { ...MEALS[0], id: "no-photo-stand-in" };
    for (const meal of [standIn, ...[...MEAL_PHOTO_WANTED].map((id) => libraryMeal(id)!)]) {
      const id = meal.id;
      expect([mealPhotoSrc(id), mealPhotoSrc(id, "full")], id).toEqual([null, null]);
      const html = renderToStaticMarkup(createElement(Dish, { meal }));
      // No file is asked for, so nothing can show as a broken image: a drawn icon stands in, and it is not read out.
      expect(html, id).not.toContain("<img");
      expect(html, id).toMatch(/<span[^>]*aria-hidden="true"[^>]*><svg/);
      expect(html.replace(/<[^>]+>/g, "").trim(), id).toBe("");
    }
    for (const meal of MEALS) {
      const photo = mealPhotoSrc(meal.id);
      expect(photo === null || existsSync(path.join(root, "public", photo)), meal.id).toBe(true);
      expect(meal.emoji, meal.id).toBeTruthy();
      if (MEAL_PHOTO_IDS.has(meal.id)) {
        expect(mealPhotoSrc(meal.id), meal.id).toBe(`/meals/thumbs/${meal.id}.webp`);
        expect(mealPhotoSrc(meal.id, "thumb"), meal.id).toBe(`/meals/thumbs/${meal.id}.webp`);
        expect(mealPhotoSrc(meal.id, "full"), meal.id).toBe(`/meals/${meal.id}.webp`);
      } else {
        expect(photo, meal.id).toBeNull();
      }
    }
    expect(mealPhotoSrc("custom-recipe")).toBeNull();
    expect(mealPhotoSrc("imported-recipe", "full")).toBeNull();
  });

  it("keeps a database photo as an override", () => {
    const meal = libraryMeal("el001")!;
    const library = bundledLibrary();
    setLibrary({
      ...library,
      meals: library.meals.map((row) => (row.id === meal.id ? { ...row, photo: "/meals/override.webp" } : row)),
    });
    expect(mealPhotoSrc("el001")).toBe("/meals/override.webp");
    expect(mealPhotoSrc("el001", "full")).toBe("/meals/override.webp");
  });

  it("renders photos from this origin in Dish", () => {
    const meal = libraryMeal("el001")!;
    const draw = (props: Partial<Parameters<typeof Dish>[0]> = {}) => renderToStaticMarkup(createElement(Dish, { meal, ...props }));
    const attr = (html: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(html.slice(html.indexOf("<img")))?.[1];
    // The small file, sized so the page never moves when it arrives, named for a screen reader, and loaded late.
    const thumb = draw();
    expect(attr(thumb, "src")).toBe("/meals/thumbs/el001.webp");
    expect([attr(thumb, "width"), attr(thumb, "height")]).toEqual(["384", "384"]);
    expect(attr(thumb, "alt")).toBe(meal.name);
    expect(attr(thumb, "loading")).toBe("lazy");
    expect(attr(thumb, "decoding")).toBe("async");
    expect(thumb).not.toMatch(/https?:\/\//);
    // The large file for a recipe.
    expect(attr(draw({ size: "full" }), "src")).toBe("/meals/el001.webp");
    expect(attr(draw({ size: "full" }), "width")).toBe("800");
    // The first photo of a screen jumps the queue. The first rows of a list only load at once.
    expect([attr(draw({ priority: true }), "loading"), attr(draw({ priority: true }), "fetchPriority")]).toEqual(["eager", "high"]);
    expect([attr(draw({ eager: true }), "loading"), attr(draw({ eager: true }), "fetchPriority")]).toEqual(["eager", "auto"]);
    // Inside a button that already says the meal's name, the photo is not read a second time.
    expect(attr(draw({ decorative: true }), "alt")).toBe("");
    // A recipe's large photo is left out when there is none, in place of an empty box.
    const noPhoto = { ...MEALS[0], id: "no-photo-stand-in" };
    expect(renderToStaticMarkup(createElement(Dish, { meal: noPhoto, photoOnly: true }))).toBe("");
    expect(renderToStaticMarkup(createElement(Dish, { meal, photoOnly: true }))).toContain("<img");
    // Today's own card is covered in tests/great-today.test.ts ("loads its photo first").
    expect(read("components/meals/MealDetails.tsx")).toContain('size="full"');
  });
});

describe("service worker cache", () => {
  it("names its cache by version and caps meal photos at runtime", () => {
    const sw = read("public/sw.js");
    expect(Number(/const CACHE = "autopilot30-v(\d+)"/.exec(sw)?.[1])).toBeGreaterThanOrEqual(11);
    expect(sw).not.toContain("autopilot30-v8");
    expect(sw).toContain('const MEALS = "autopilot30-meals-v1"');
    expect(sw).toContain("const MEAL_LIMIT = 80");
    expect(sw).toContain("SHELL = [");
    expect(sw).not.toMatch(/SHELL = \[[^\]]*\/meals\/el/);
    expect(sw).toContain("\\/meals\\/(?:thumbs\\/)?");
  });
});

describe("macro UI rounding", () => {
  it("rounds displayed macros from unrounded helper totals", () => {
    const meal = { ...getMeal("m01"), calories: 330, proteinG: 28, carbs: 42, fat: 5, fiber: 5 };
    const scaled = scaleMealMacros(meal, 1.25);
    expect(scaled.calories).toBe(412.5);
    expect(roundMacro(scaled.calories)).toBe(413);
    expect(formatMealMacroLine(scaled)).toBe(
      `${Math.round(scaled.proteinG)} g protein · ${Math.round(scaled.carbs)} g carbs · ${Math.round(scaled.fat)} g fat · ${Math.round(scaled.fiber)} g fiber`,
    );
    expect(formatMealMacroLine(scaleMealMacros(meal, 1))).toBe("28 g protein · 42 g carbs · 5 g fat · 5 g fiber");

    const [day] = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" });
    const target = 1630;
    const eatenDay = { ...day, meals: day.meals.map((mealPlan, i) => ({ ...mealPlan, eaten: i === 0 })) };
    const eaten = computeEatenMacros(eatenDay, target);
    const planned = computeDayMacros(day, target);
    expect(formatMacroPair(eaten.calories, planned.calories, "kcal")).toBe(
      `${Math.round(eaten.calories).toLocaleString("en-US")} / ${Math.round(planned.calories).toLocaleString("en-US")} kcal`,
    );
    const portion = dayPortions(eatenDay, target)[eatenDay.meals[0].slot].portion;
    expect(formatMealMacroLine(scaleMealMacros(getMeal(eatenDay.meals[0].mealId), portion))).toContain(" g protein · ");
  });

  it("uses Math.round in the Today totals drawer and meal recipe macros", () => {
    expect(read("components/meals/macroFormat.ts")).toContain("Math.round");
    expect(read("components/today/TodayMacros.tsx")).toContain("computeEatenMacros");
    expect(read("components/today/TodayMacros.tsx")).toContain("computeDayMacros");
    expect(read("components/today/TodayMacros.tsx")).toContain("Today&apos;s totals");
    expect(read("components/today/TodayMacros.tsx")).toContain("Auto-calculated");
    expect(read("components/today/TodayMacros.tsx")).toContain("useState(false)");
    // Every row in one form, "40 / 152 g": its label already says which figure it is.
    expect(read("components/today/TodayMacros.tsx")).toContain("formatMacroPair(eaten[row.key], planned[row.key], row.unit)");
    expect(read("components/today/TodayMacros.tsx")).not.toMatch(/unit: "g \w/);
    expect(read("components/meals/MealDetails.tsx")).toContain("scaleMealMacros");
    expect(read("components/meals/MealDetails.tsx")).toContain("formatMealMacroLine");
    expect(read("components/today/MealCard.tsx")).toContain("portion={size.portion}");
    // The library's recipe is drawn, not read as text, in tests/great-meals.test.tsx.
  });
});

describe("favorite meals UI", () => {
  it("toggles favorites and filming mode starts with three", () => {
    expect(toggleFavoriteMealIds([], "el001")).toEqual(["el001"]);
    expect(toggleFavoriteMealIds(["el001"], "el001")).toEqual([]);
    expect(isFavoriteMeal(["m01", "m07", "m21"], "m01")).toBe(true);
    expect(createFilmingState("2027-01-12").favoriteMealIds).toHaveLength(3);
  });

  it("wires a 44px heart with a label and stopPropagation on meal cards", () => {
    const heart = read("components/meals/FavoriteMealButton.tsx");
    expect(heart).toContain("toggleFavoriteMeal");
    expect(heart).toContain("aria-label");
    expect(heart).toContain("stopPropagation");
    expect(heart).toContain("size-11");
    expect(read("components/today/MealCard.tsx")).toContain("FavoriteMealButton");
    expect(read("components/meals/MealLibraryCard.tsx")).toContain("FavoriteMealButton");
  });

  it("adds a Favorites filter chip and empty state in the meal library", () => {
    expect(read("components/meals/FilterPills.tsx")).toContain("Favorites");
    expect(read("components/meals/FilterPills.tsx")).toContain("flex-wrap");
    expect(read("components/screens/Meals.tsx")).toContain("filter.favorites");
    expect(read("components/screens/Meals.tsx")).toContain("No favorites yet");
  });
});

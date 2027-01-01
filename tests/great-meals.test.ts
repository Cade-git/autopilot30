import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dish } from "@/components/meals/Dish";
import { DotLine } from "@/components/meals/DotLine";
import { FastFoodCard } from "@/components/meals/FastFoodCard";
import { FilterPills } from "@/components/meals/FilterPills";
import { servingFacts, shownBrand, shownFoodName, shownServing } from "@/components/meals/foodNames";
import { MealDetails } from "@/components/meals/MealDetails";
import { MealLibraryCard } from "@/components/meals/MealLibraryCard";
import { MealSheet } from "@/components/meals/MealSheet";
import { dayPillText, hrefForView, MEALS_VIEWS, mootTags, scrollEdges, tabAfterKey, viewFromSearch, viewNamedBy, viewOnArrival } from "@/components/meals/mealsView";
import { addCardMode } from "@/components/meals/MyRecipes";
import { OrderFinder } from "@/components/meals/OrderFinder";
import { PillFade } from "@/components/meals/PillFade";
import { firstStep, linkProblem, onlyLinks, RecipeImportPanel, rememberedStatus } from "@/components/meals/RecipeImport";
import { hasEnoughToSave, openingForm, RecipeReview } from "@/components/meals/RecipeImportReview";
import { recipeRebuildPending } from "@/components/meals/RecipePlanControl";
import { mealColumns } from "@/components/meals/ThirtyDayPlan";
import { WholeWords } from "@/components/meals/WholeWords";
import { emptyRecipeDraft, parseRecipeText } from "@/lib/logic/customRecipes";
import { libraryMeal } from "@/lib/data/library";
import { MEAL_PHOTO_WANTED } from "@/lib/data/mealPhotoIds";
import { MEALS } from "@/lib/data/meals";
import { FAST_FOOD } from "@/lib/data/fastFood";
import type { ImportStatus, SharedRecipe } from "@/lib/recipeImport";

// The heart reads the saved favorites. Here one meal is a favorite and nothing is saved anywhere.
vi.mock("@/lib/store", () => ({
  useApp: () => ({ state: { favoriteMealIds: ["el001"], customRecipes: [] }, toggleFavoriteMeal: () => {}, toggleRecipePin: () => {}, accountUser: "someone" }),
}));

const draw = (node: ReactElement) => renderToStaticMarkup(node);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const meal = libraryMeal("el001")!;
const eater = { dislikes: [], diet: "everything" as const };

describe("the views of Meals", () => {
  it("opens on the view the address names, and on the plan otherwise", () => {
    for (const view of MEALS_VIEWS) expect(viewFromSearch(`?tab=${view.id}`)).toBe(view.id);
    expect(viewFromSearch("")).toBe("plan");
    expect(viewFromSearch("?tab=")).toBe("plan");
    expect(viewFromSearch("?tab=settings")).toBe("plan");
    // The two links the app already hands out keep working.
    expect(viewFromSearch("?tab=recipes")).toBe("recipes");
    expect(viewFromSearch("?eatingOut=1")).toBe("out");
    expect(viewFromSearch("?eatingOut=1&tab=library")).toBe("out");
  });

  it("writes an address that reopens the same view", () => {
    for (const view of MEALS_VIEWS) {
      const href = hrefForView(view.id);
      expect(viewFromSearch(href.slice("/meals".length))).toBe(view.id);
    }
    // A plain link to Meals is still the plan, so the tab bar's link needs no change.
    expect(hrefForView("plan")).toBe("/meals");
  });

  it("follows a link from another screen to the view it names, while the screen is kept alive", () => {
    // Today's "Eating out?" link, with Meals last left on the library.
    expect(viewOnArrival("/meals", "?eatingOut=1", "library")).toBe("out");
    // Back from the import page, and the redirect after an imported recipe is saved.
    expect(viewOnArrival("/meals", "?tab=recipes", "plan")).toBe("recipes");
    expect(viewOnArrival("/meals", "?tab=recipes", "out")).toBe("recipes");
    // A link that asks for the plan by name gets the plan, whatever was open.
    expect(viewOnArrival("/meals", "?tab=plan", "search")).toBe("plan");
    for (const from of MEALS_VIEWS) for (const to of MEALS_VIEWS) expect(viewOnArrival("/meals", hrefForView(to.id).slice("/meals".length) || "?tab=plan", from.id)).toBe(to.id);
  });

  it("stays on the view that was left when the tab bar or a swipe brings Meals back", () => {
    for (const view of MEALS_VIEWS) {
      expect(viewOnArrival("/meals", "", view.id)).toBe(view.id);
      expect(viewOnArrival("/meals", "?tab=nonsense", view.id)).toBe(view.id);
    }
    expect(viewNamedBy("")).toBeNull();
    expect(viewNamedBy("?tab=library")).toBe("library");
    expect(viewNamedBy("?eatingOut=1")).toBe("out");
  });

  it("does not move while the address is on another screen, whatever that address says", () => {
    // The pager draws Meals beside Today during a swipe: Today's address is not a reason to change view.
    expect(viewOnArrival("/today", "?tab=recipes", "library")).toBe("library");
    expect(viewOnArrival("/meals/import", "?tab=out", "plan")).toBe("plan");
    expect(viewOnArrival(null, "?eatingOut=1", "search")).toBe("search");
  });

  it("moves between the tabs with the arrow keys", () => {
    expect(tabAfterKey("ArrowRight", 0, 5)).toBe(1);
    expect(tabAfterKey("ArrowRight", 4, 5)).toBe(0);
    expect(tabAfterKey("ArrowLeft", 0, 5)).toBe(4);
    expect(tabAfterKey("Home", 3, 5)).toBe(0);
    expect(tabAfterKey("End", 1, 5)).toBe(4);
    expect(tabAfterKey("Enter", 1, 5)).toBeNull();
    expect(tabAfterKey("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("a pill bar that scrolls sideways", () => {
  it("fades the end that has more to show, and only that end", () => {
    expect(scrollEdges({ scrollLeft: 0, clientWidth: 286, scrollWidth: 577 })).toEqual({ left: false, right: true });
    expect(scrollEdges({ scrollLeft: 120, clientWidth: 286, scrollWidth: 577 })).toEqual({ left: true, right: true });
    expect(scrollEdges({ scrollLeft: 291, clientWidth: 286, scrollWidth: 577 })).toEqual({ left: true, right: false });
    // A bar that fits has nothing to hint at. Phones report fractions, so a pixel or two is not "more".
    expect(scrollEdges({ scrollLeft: 0, clientWidth: 356, scrollWidth: 356 })).toEqual({ left: false, right: false });
    expect(scrollEdges({ scrollLeft: 1.5, clientWidth: 356, scrollWidth: 357.4 })).toEqual({ left: false, right: false });
  });

  it("draws the fades over the bar without taking a tap or a place in what is read out", () => {
    const html = draw(createElement(PillFade, null, createElement("div", { role: "group", "aria-label": "Days" }, "bar")));
    const fades = html.match(/<span[^>]*data-fade="(left|right)"[^>]*>/g) ?? [];
    expect(fades).toHaveLength(2);
    for (const fade of fades) {
      expect(fade).toContain('aria-hidden="true"');
      expect(fade).toContain("pointer-events-none");
    }
    // Their layer ends at the bar, so on a scrolled page they pass under the sticky top bar and never over it.
    expect(/^<div class="([^"]*)"/.exec(html)![1].split(" ")).toContain("isolate");
    // The bar itself is untouched and comes first, so it stays the thing that scrolls.
    expect(html.indexOf('role="group"')).toBeLessThan(html.indexOf("data-fade"));
  });
});

describe("the day pills of the plan", () => {
  it("say the weekday, short on the pill and in full for a screen reader", () => {
    expect(dayPillText(1, "2026-12-31")).toEqual({ weekday: "Thu", spoken: "Day 1, Thursday" });
    expect(dayPillText(4, "2027-01-03")).toEqual({ weekday: "Sun", spoken: "Day 4, Sunday" });
    expect(dayPillText(30, "2027-01-29")).toEqual({ weekday: "Fri", spoken: "Day 30, Friday" });
    // Every weekday has its own three letters, so no two pills of a week look alike.
    const week = Array.from({ length: 7 }, (_, i) => dayPillText(i + 1, `2027-02-0${i + 1}`).weekday);
    expect(new Set(week).size).toBe(7);
    // A date that cannot be read still gets its number.
    expect(dayPillText(3, "")).toEqual({ weekday: "", spoken: "Day 3" });
  });
});

describe("the meal library", () => {
  it("draws a card as one button that opens the recipe, with the heart beside it", () => {
    const html = draw(createElement(MealLibraryCard, { meal, fitsDiet: true, onOpen: () => {} }));
    const opener = /<button[^>]*aria-haspopup="dialog"[^>]*>([^]*?)<\/button>/.exec(html);
    expect(opener).not.toBeNull();
    const said = words(opener![1]);
    expect(said).toContain(meal.name);
    expect(said).toContain(`${meal.calories} kcal`);
    expect(said).toContain(`${meal.proteinG} g protein`);
    // The button already says the name, so its photo is not read out as well.
    expect(opener![1]).toContain('alt=""');
    // Its tags are part of the same button, under the numbers.
    for (const tag of meal.tags.includes("vegetarian") ? ["Vegetarian"] : []) expect(said).toContain(tag);
    expect(said).toMatch(new RegExp(`${meal.calories} kcal · ${meal.proteinG} g protein`));
    // The heart is its own button, outside the first, and says what it will do.
    const rest = html.replace(opener![0], "");
    expect(rest).toContain(`aria-label="Remove ${meal.name} from favorites"`);
    // "Remove" already tells the state. Pressed as well, it would say the opposite.
    expect(rest).not.toContain("aria-pressed");
    expect(html).not.toContain("aria-expanded");
  });

  it("keeps the warning on a meal outside the food preference, on the card and in the sheet", () => {
    for (const fitsDiet of [true, false]) {
      const card = words(draw(createElement(MealLibraryCard, { meal, fitsDiet, onOpen: () => {} })));
      const sheet = words(draw(createElement(MealSheet, { meal, fitsDiet, eater, onUse: () => {}, onClose: () => {} })));
      expect(card.includes("Outside your food preference")).toBe(!fitsDiet);
      expect(sheet.includes("Outside your food preference")).toBe(!fitsDiet);
    }
  });

  it("opens the whole recipe in a sheet named for the meal, with Use for today held under it", () => {
    const html = draw(createElement(MealSheet, { meal, fitsDiet: true, eater, onUse: () => {}, onClose: () => {} }));
    expect(html).toMatch(new RegExp(`<dialog[^>]*aria-label="${meal.name}"`));
    const foot = html.indexOf("data-sheet-foot");
    expect(foot).toBeGreaterThan(0);
    expect(words(html.slice(foot))).toContain("Use for today");
    // Everything the open card used to hold is above the button: the large photo, ingredients, steps, the heart.
    const body = html.slice(0, foot);
    expect(body).toContain(`src="/meals/${meal.id}.webp"`);
    for (const ingredient of meal.ingredients) expect(words(body)).toContain(ingredient.name);
    for (const step of meal.steps) expect(words(body)).toContain(step);
    expect(body).toContain(`aria-label="Remove ${meal.name} from favorites"`);
    expect(words(body)).toContain("How to portion");
  });

  it("closes the sheet before it uses the meal, so the toast with Undo is not hidden behind it", () => {
    const calls: string[] = [];
    const sheet = MealSheet({ meal, fitsDiet: true, eater, onUse: (id) => calls.push(`use ${id}`), onClose: () => calls.push("close") }) as ReactElement<{ footer: ReactElement<{ onClick: () => void }> }>;
    sheet.props.footer.props.onClick();
    expect(calls).toEqual(["close", `use ${meal.id}`]);
  });

  it("never calls a meal vegan, on a card or in its sheet", () => {
    const plantLike = MEALS.filter((m) => /^el(22[5-9]|2[34]\d|25[0-5])$/.test(m.id));
    expect(plantLike).toHaveLength(31);
    for (const m of plantLike) {
      const card = words(draw(createElement(MealLibraryCard, { meal: m, fitsDiet: true, onOpen: () => {} })));
      const sheet = words(draw(createElement(MealSheet, { meal: m, fitsDiet: true, eater, onUse: () => {}, onClose: () => {} })));
      expect(`${card} ${sheet}`, m.id).not.toMatch(/vegan|safe to eat/i);
    }
  });

  it("does not offer a tag filter that could not change the list", () => {
    const all = [{ tags: ["vegetarian", "quick"] as const }, { tags: ["vegetarian", "microwave_only"] as const }].map((m) => ({ tags: [...m.tags] }));
    expect(mootTags(all, ["microwave_only", "vegetarian"], [])).toEqual(["vegetarian"]);
    // A filter that is switched on stays, so it can be switched off.
    expect(mootTags(all, ["microwave_only", "vegetarian"], ["vegetarian"])).toEqual([]);
    // With meat on offer too, the filter means something again.
    expect(mootTags([...all, { tags: ["quick"] }], ["microwave_only", "vegetarian"], [])).toEqual([]);
    expect(mootTags([], ["vegetarian"], [])).toEqual([]);

    const filter = { slot: null, tags: [], favorites: false };
    const shown = words(draw(createElement(FilterPills, { value: filter, onChange: () => {} })));
    const fewer = words(draw(createElement(FilterPills, { value: filter, onChange: () => {}, hiddenTags: ["vegetarian"] })));
    for (const label of ["Favorites", "Microwave-Only", "Vegetarian"]) expect(shown).toContain(label);
    expect(fewer).toContain("Microwave-Only");
    expect(fewer).not.toContain("Vegetarian");
  });

  it("ticks a filter chip that is on, so it is not told by color alone", () => {
    const html = draw(createElement(FilterPills, { value: { slot: null, tags: ["microwave_only"], favorites: true }, onChange: () => {} }));
    const chips = html.match(/<button[^>]*aria-pressed="(true|false)"[^>]*>.*?<\/button>/g) ?? [];
    const chip = (label: string) => chips.find((c) => words(c) === label)!;
    expect(chip("Favorites")).toContain('aria-pressed="true"');
    expect(chip("Favorites")).toContain("<svg");
    expect(chip("Microwave-Only")).toContain("<svg");
    expect(chip("Vegetarian")).toContain('aria-pressed="false"');
    expect(chip("Vegetarian")).not.toContain("<svg");
    // The tick is a picture of the state the button already says, so it is hidden from a screen reader.
    expect(chip("Favorites")).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("ends the filters with the control it is given, after the chips", () => {
    const html = draw(createElement(FilterPills, { value: { slot: null, tags: [], favorites: false }, onChange: () => {}, trailing: createElement("button", { role: "switch", "aria-checked": false }, "Show all meals") }));
    expect(html).toContain('role="switch"');
    expect(html.indexOf("Show all meals")).toBeGreaterThan(html.indexOf("Microwave-Only"));
    // It is not one of the tag filters.
    const tags = html.slice(html.indexOf('aria-label="Meal tags"'));
    expect(tags.slice(0, tags.indexOf("Show all meals"))).toContain("</div>");
    expect(draw(createElement(FilterPills, { value: { slot: null, tags: [], favorites: false }, onChange: () => {} }))).not.toContain('role="switch"');
  });
});

describe("the day's meals on a wide screen", () => {
  it("are two stacks in the order of the day, so an open recipe only makes its own stack longer", () => {
    expect(mealColumns(["breakfast", "lunch", "dinner", "snack"])).toEqual([["breakfast", "lunch"], ["dinner", "snack"]]);
    expect(mealColumns(["breakfast", "lunch", "dinner"])).toEqual([["breakfast", "lunch"], ["dinner"]]);
    expect(mealColumns(["dinner"])).toEqual([["dinner"], []]);
    expect(mealColumns([])).toEqual([[], []]);
    // Read one stack after the other, it is still the day from first meal to last.
    const day = ["breakfast", "lunch", "dinner", "snack", "late snack"];
    expect(mealColumns(day).flat()).toEqual(day);
  });
});

describe("a meal without a photo", () => {
  it("gets a picture for its meal of the day, so a list of them is not one tile repeated", () => {
    // Every library meal has a photo now, so meals the photo list does not know stand in for ones without a photo.
    const listed = MEALS.filter((m) => MEAL_PHOTO_WANTED.has(m.id));
    const noPhoto = listed.length ? listed : MEALS.map((m) => ({ ...m, id: "no-photo-stand-in" }));
    const tile = (slot: string) => {
      const found = noPhoto.find((m) => m.slot === slot) ?? { ...noPhoto[0], slot };
      return /data-slot-icon="([^"]+)"/.exec(draw(createElement(Dish, { meal: found as never })))?.[1];
    };
    expect(["breakfast", "lunch", "dinner", "snack"].map(tile)).toEqual(["breakfast", "lunch", "dinner", "snack"]);
    // It is a picture only: nothing in it is read out, and it never says what the meal is in words.
    const html = draw(createElement(Dish, { meal: noPhoto[0] }));
    expect(html).toContain('aria-hidden="true"');
    expect(words(html)).toBe("");
    expect(html).not.toContain("<img");
  });
});

describe("facts on one line", () => {
  it("puts a dot between facts, never before the first, and keeps each fact whole", () => {
    const html = draw(createElement(DotLine, { items: ["35 min", "442 kcal", "24 g protein"] }));
    expect(words(html)).toBe("35 min · 442 kcal · 24 g protein");
    const facts = html.match(/<span class="[^"]*whitespace-nowrap[^"]*">.*?<\/span>(?=<span class="[^"]*whitespace-nowrap|<\/span>)/g) ?? [];
    expect(facts.map(words)).toEqual(["35 min", "· 442 kcal", "· 24 g protein"]);
    // The dots are drawn, not read out one by one.
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2);
  });

  it("breaks four facts two and two when they do not fit on one line", () => {
    const facts = ["133 kcal", "23 g protein", "9 g carbs", "1 g fat"];
    const html = draw(createElement(DotLine, { items: facts, pairs: true }));
    expect(words(html)).toBe("133 kcal · 23 g protein · 9 g carbs · 1 g fat");
    // Each pair is one piece of the wrapping line.
    const pairs = html.split('<span class="flex">').slice(1).map(words);
    expect(pairs).toEqual(["133 kcal · 23 g protein", "· 9 g carbs · 1 g fat"]);
  });

  it("keeps a short hyphenated word of a name on one line, and changes no letter of it", () => {
    const html = draw(createElement(WholeWords, null, "Beef and Broccoli Stir-Fry"));
    expect(html).toBe('Beef and Broccoli <span class="whitespace-nowrap">Stir-Fry</span>');
    expect(draw(createElement(WholeWords, null, "Lentil Soup"))).toBe("Lentil Soup");
    // A long one may still break, so it never runs out of a narrow card.
    expect(draw(createElement(WholeWords, null, "Slow-Cooker-Style Beans"))).toBe("Slow-Cooker-Style Beans");
    for (const m of MEALS) expect(words(draw(createElement("p", null, createElement(WholeWords, null, m.name)))).replace(/ (?=[,)])/g, "")).toBe(m.name);
  });
});

describe("food search results", () => {
  it("writes a name or a brand that shouts as a title, and leaves any other as its maker wrote it", () => {
    expect(shownFoodName("GREEK YOGURT")).toBe("Greek Yogurt");
    expect(shownFoodName("TRADER JOE'S")).toBe("Trader Joe's");
    expect(shownFoodName("FRESH & EASY")).toBe("Fresh & Easy");
    expect(shownFoodName("GREEN MOUNTAIN CREAMERY")).toBe("Green Mountain Creamery");
    expect(shownFoodName("GREEK YOGURT, PLAIN (2% MILKFAT)")).toBe("Greek Yogurt, Plain (2% Milkfat)");
    expect(shownFoodName("PROTEIN BAR 20G")).toBe("Protein Bar 20g");
    expect(shownFoodName("CAFÉ ÉCLAIR")).toBe("Café Éclair");
    for (const kept of ["Greek Yogurt Mango on the Bottom", "chobani", "Chobani", "siggi's", "iPhone", "A", "", "2%"]) expect(shownFoodName(kept)).toBe(kept);
  });

  it("writes a small-letter brand with capitals, leaves out one that only repeats the name, and spaces a serving size", () => {
    expect(shownBrand("chobani", "Greek Yogurt")).toBe("Chobani");
    expect(shownBrand("TRADER JOE'S", "Eggs")).toBe("Trader Joe's");
    expect(shownBrand("siggi's", "Skyr")).toBe("Siggi's");
    expect(shownBrand("Fage Total", "Yogurt")).toBe("Fage Total");
    expect(shownBrand("chobani", "Chobani")).toBe("");
    expect(shownBrand("", "Eggs")).toBe("");
    expect(shownBrand(undefined, "Eggs")).toBe("");
    expect(shownServing("160g")).toBe("160 g");
    expect(shownServing("1 container (5.3oz)")).toBe("1 container (5.3 oz)");
    for (const kept of ["150 g", "1 large", "2 eggs", ""]) expect(shownServing(kept)).toBe(kept);
  });

  it("says what a serving holds in words, for the serving size that is picked", () => {
    const food = { calories: 133.2, proteinG: 22.6, carbs: 9.4, fat: 0.9 };
    expect(servingFacts(food)).toEqual(["133 kcal", "23 g protein", "9 g carbs", "1 g fat"]);
    expect(servingFacts(food, 2)).toEqual(["266 kcal", "45 g protein", "19 g carbs", "2 g fat"]);
    expect(servingFacts(food, 0.5).join(" · ")).toBe("67 kcal · 11 g protein · 5 g carbs · 0 g fat");
  });
});

describe("a recipe, wherever it is read", () => {
  it("shows the large photo only where it is asked for, and never an empty box", () => {
    expect(draw(createElement(MealDetails, { meal }))).not.toContain("<img");
    expect(draw(createElement(MealDetails, { meal, hero: true }))).toContain(`src="/meals/${meal.id}.webp"`);
    const noPhoto = { ...meal, id: "no-photo-stand-in" };
    const html = draw(createElement(MealDetails, { meal: noPhoto, hero: true }));
    expect(html).not.toContain("<img");
    expect(html).not.toContain("photo-well");
  });

  it("puts the food before the numbers: ingredients, steps and portions, then what the plate adds up to", () => {
    const text = words(draw(createElement(MealDetails, { meal, eater })));
    const at = (label: string) => text.indexOf(label);
    for (const label of ["Ingredients for", "Steps", "How to portion", "Your plate:"]) expect(at(label), label).toBeGreaterThan(-1);
    expect(at("Ingredients for")).toBeLessThan(at("Steps"));
    expect(at("Steps")).toBeLessThan(at("How to portion"));
    expect(at("How to portion")).toBeLessThan(at("Your plate:"));
    // Said once.
    expect(text.split("Your plate:")).toHaveLength(2);
  });

  it("numbers the steps in order, as a list", () => {
    const html = draw(createElement(MealDetails, { meal }));
    const list = /<ol[^>]*role="list"[^>]*>([^]*?)<\/ol>/.exec(html);
    expect(list).not.toBeNull();
    const items = list![1].split("</li>").filter((item) => item.includes("<li"));
    expect(items).toHaveLength(meal.steps.length);
    items.forEach((item, n) => expect(words(item)).toBe(`${n + 1} ${meal.steps[n]}`));
  });

  it("leaves the food-safety wording of a leftover exactly as it was", () => {
    expect(words(draw(createElement(MealDetails, { meal, batchRole: "leftover" })))).toContain(
      "Leftover from last night (1 saved portion). Reheat until steaming hot (165°F). If it sat out more than 2 hours, throw it out.",
    );
  });
});

describe("recipe import", () => {
  const status = (link: boolean, photo: boolean): ImportStatus => ({
    link: { enabled: link },
    photo: { enabled: photo, remainingToday: 3, dailyLimit: 3 },
  });
  const nothing = { sharedLink: false, sharedPhotos: false, justSaved: false };

  it("goes straight to the link field when a link is the only way in", () => {
    expect(onlyLinks(status(true, false))).toBe(true);
    expect(firstStep(status(true, false), nothing)).toBe("link");
    // With a second way in there is a choice to make, so the choices are shown.
    expect(onlyLinks(status(true, true))).toBe(false);
    expect(firstStep(status(true, true), nothing)).toBe("choose");
    expect(firstStep(status(false, true), nothing)).toBe("choose");
  });

  it("still opens on whatever was shared from the phone", () => {
    expect(firstStep(status(true, true), { ...nothing, sharedLink: true })).toBe("link");
    expect(firstStep(status(true, true), { ...nothing, sharedLink: true, sharedPhotos: true })).toBe("choose");
    expect(firstStep(status(true, true), { ...nothing, justSaved: true })).toBe("link");
    expect(firstStep(status(false, true), { ...nothing, justSaved: true })).toBe("choose");
  });

  it("says what to do instead with a video link or a shared video, and sends neither", () => {
    const open = (shared: SharedRecipe) => draw(createElement(RecipeImportPanel, { status: status(true, true), savedCount: 0, shared, onDraft: () => {}, onChecked: () => {} }));
    const submit = (html: string) => /<button[^>]*type="submit"[^>]*>/.exec(html)![0];
    for (const link of ["https://www.tiktok.com/@cook/video/123", "https://vm.tiktok.com/ZM123/", "https://youtu.be/dQw4w9WgXcQ", "https://www.instagram.com/reel/abc/"]) {
      const html = open({ files: [], link, start: true });
      expect(words(html), link).toContain("Paste a link from a recipe site or food blog.");
      expect(submit(html), link).toContain(` disabled=""`);
    }
    const page = open({ files: [], link: "https://example.com/soup" });
    expect(words(page)).not.toContain("Paste a link from a recipe site or food blog.");
    expect(submit(page)).not.toContain(` disabled=""`);
    const clip = open({ files: [new File(["x"], "shared", { type: "video/mp4" })], link: "" });
    expect(words(clip)).toContain("We can't read videos. Choose another way below.");
    expect(words(clip)).toContain("Take or upload photo");
  });

  it("shows the last answer about importing only to the person it was for", () => {
    const answer = status(true, false);
    expect(rememberedStatus(null, "a")).toBeUndefined();
    expect(rememberedStatus({ who: "a", status: answer }, "a")).toBe(answer);
    // "Nothing can be imported" is an answer too, and is remembered as one.
    expect(rememberedStatus({ who: "a", status: null }, "a")).toBeNull();
    // After a sign-out, or for a different account, nothing of the last person's is shown.
    expect(rememberedStatus({ who: "a", status: answer }, "b")).toBeUndefined();
    expect(rememberedStatus({ who: "a", status: answer }, null)).toBeUndefined();
  });
});

describe("an eating-out order", () => {
  it("says in words whether it fits, and keeps both actions", () => {
    const order = FAST_FOOD[0];
    const card = (badge: string, fits: boolean) => draw(createElement(FastFoodCard, { order, badge, fits, action: "I ate this for dinner", onAction: () => {}, secondaryAction: "Plan it for dinner", onSecondary: () => {} }));
    const fits = card("Fits today", true);
    const over = card("120 kcal over", false);
    expect(words(fits)).toContain("Fits today");
    expect(words(over)).toContain("120 kcal over");
    for (const html of [fits, over]) {
      expect(words(html)).toContain(order.chain);
      expect(html.match(/<button/g)).toHaveLength(2);
      expect(words(html)).toContain("I ate this for dinner");
      expect(words(html)).toContain("Plan it for dinner");
    }
    // An order over the room left is not painted as a warning.
    expect(over).not.toMatch(/streak|danger/);
  });

  it("offers the first action as the button and the second after it, each of them a real button", () => {
    const order = FAST_FOOD[0];
    const pressed: string[] = [];
    const html = draw(createElement(FastFoodCard, { order, action: "I ate this for dinner", onAction: () => pressed.push("ate"), secondaryAction: "Plan it for dinner", onSecondary: () => pressed.push("plan") }));
    const buttons = html.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons.map(words)).toEqual(["I ate this for dinner", "Plan it for dinner"]);
    for (const button of buttons) expect(button).toContain('type="button"');
    // Without a second action there is one button, not an empty place for another.
    const one = draw(createElement(FastFoodCard, { order, action: "Use this", onAction: () => {} }));
    expect(one.match(/<button/g)).toHaveLength(1);
  });

  it("keeps each figure whole when the line wraps, with its dot travelling in front of it", () => {
    const order = FAST_FOOD[0];
    const html = draw(createElement(FastFoodCard, { order, action: "Use this", onAction: () => {} }));
    expect(words(html)).toMatch(new RegExp(`approx\\. ${order.calories} kcal · ${order.proteinG} g protein · [\\d.]+ g per 100 kcal`));
    // The figure and the dot before it are one piece that does not break.
    const pieces = html.match(/<span class="[^"]*whitespace-nowrap[^"]*">.*?<\/span>(?=<span class="[^"]*whitespace-nowrap|<\/span>)/g) ?? [];
    expect(pieces.map(words)).toContain(`· ${words(html).match(/[\d.]+ g per 100 kcal/)![0]}`);
    expect(pieces.map(words)[0]).toBe(`approx. ${order.calories} kcal`);
  });

  it("searches restaurants in a plain text field, so the app's own clear button is the only one", () => {
    const html = draw(createElement(OrderFinder, { diet: "everything", slot: "dinner", room: { remainingCalories: 700, remainingProteinG: 40 }, action: "Use this", onPick: () => {} }));
    const field = /<input[^>]*>/.exec(html)![0];
    expect(field).toContain('aria-label="Search a restaurant"');
    expect(field).toContain('type="text"');
    expect(field).toMatch(/inputmode="search"/i);
    expect(field).not.toContain("outline-none");
    // Nothing typed yet, so there is nothing to clear.
    expect(html).not.toContain('aria-label="Clear search"');
  });
});

describe("My Recipes", () => {
  it("opens the add card as its buttons, and in full only once one of them is picked", () => {
    expect(addCardMode(null)).toBeNull();
    expect(addCardMode("paste")).toBe("paste");
    expect(addCardMode("manual")).toBe("manual");
  });

  it("starts a blank recipe with an empty title and ingredient and two real steps, and keeps what a pasted or saved recipe already says", () => {
    const blank = openingForm(emptyRecipeDraft(), true);
    expect(blank.title).toBe("");
    // The steps are real text to keep or change, so nothing is saved that was not on the screen.
    expect(blank.steps).toBe(emptyRecipeDraft().steps.join("\n"));
    expect(blank.steps).not.toBe("");
    expect(blank.rows).toHaveLength(1);
    expect(blank.rows[0].name).toBe("");
    // The numbers keep their starting values, which are on the screen.
    expect(blank.calories).toBe(String(emptyRecipeDraft().calories));
    expect(blank.servings).toBe("1");
    const pasted = openingForm(parseRecipeText("Bean Chili\n1 can black beans\n1 cup salsa\nSimmer for ten minutes."), false);
    expect(pasted.title).toBe("Bean Chili");
    expect(pasted.rows.some((row) => /black beans/i.test(row.name))).toBe(true);
  });

  it("cannot save a recipe until it has a title, one ingredient and one step", () => {
    const blank = openingForm(emptyRecipeDraft(), true);
    expect(hasEnoughToSave(blank)).toBe(false);
    expect(hasEnoughToSave({ ...blank, title: "Bean Chili" })).toBe(false);
    expect(hasEnoughToSave({ ...blank, rows: [{ ...blank.rows[0], name: "Black beans" }] })).toBe(false);
    expect(hasEnoughToSave({ ...blank, title: "   ", rows: [{ ...blank.rows[0], name: "Black beans" }] })).toBe(false);
    expect(hasEnoughToSave({ ...blank, title: "Bean Chili", rows: [{ ...blank.rows[0], name: "Black beans" }] })).toBe(true);
    // Steps that were cleared would come back as example lines nobody saw, and so would an ingredient that reads as a step.
    expect(hasEnoughToSave({ ...blank, title: "Bean Chili", steps: " \n ", rows: [{ ...blank.rows[0], name: "Black beans" }] })).toBe(false);
    expect(hasEnoughToSave({ ...blank, title: "Bean Chili", rows: [{ ...blank.rows[0], name: "Simmer for ten minutes" }] })).toBe(false);
    // An empty number would be saved as the starting one.
    const typed = { ...blank, title: "Bean Chili", rows: [{ ...blank.rows[0], name: "Black beans" }] };
    for (const key of ["servings", "calories", "proteinG", "carbs", "fat", "fiber"] as const) expect(hasEnoughToSave({ ...typed, [key]: " " }), key).toBe(false);
    expect(hasEnoughToSave({ ...typed, servings: "1/2", fiber: "0" })).toBe(true);
    // The clean-up would raise these to a number nobody typed.
    for (const low of [{ servings: "0" }, { servings: "0.1" }, { calories: "0" }, { calories: "19" }]) expect(hasEnoughToSave({ ...typed, ...low }), JSON.stringify(low)).toBe(false);
    expect(hasEnoughToSave({ ...typed, servings: "0.25", calories: "20" })).toBe(true);
  });

  it("draws a blank recipe with examples as placeholders, both save buttons off, and the meal as a four-way switch", () => {
    const state = { targets: { calorieTarget: 1800, proteinFloorG: 120 }, foodDislikes: [], profile: { dietPreference: "everything" }, customRecipes: [] } as never;
    const html = draw(createElement(RecipeReview, { state, draft: emptyRecipeDraft(), note: "", source: "manual", onClose: () => {}, onSave: async () => {} }));
    const title = /<input[^>]*maxLength="80"[^>]*>/i.exec(html)![0];
    expect(title).toContain('placeholder="Custom recipe"');
    expect(title).toContain('value=""');
    expect(html).toContain('placeholder="Main ingredient"');
    expect(html).not.toContain('value="Main ingredient"');
    const steps = /<textarea([^>]*)>([^<]*)<\/textarea>/.exec(html)!;
    expect(steps[1]).not.toContain("placeholder");
    expect(steps[2].trim().split("\n")).toEqual(emptyRecipeDraft().steps);
    const saves = (html.match(/<button[^>]*>(?:(?!<\/button>)[^])*<\/button>/g) ?? []).filter((button) => /Save/.test(words(button)));
    expect(saves.map(words)).toEqual(expect.arrayContaining(["Save and add to this week", "Save recipe"]));
    for (const button of saves) expect(button).toMatch(/<button[^>]*\sdisabled/);
    // The meal of the day is picked with the same four names as Eating-Out Rescue, not from a browser menu.
    expect(html).not.toContain("<select");
    const group = /<div[^>]*role="radiogroup"[^>]*aria-label="Meal slot"[^>]*>([^]*?)<\/div>/.exec(html);
    expect(group).not.toBeNull();
    expect((group![1].match(/<button[^>]*role="radio"[^>]*>.*?<\/button>/g) ?? []).map(words)).toEqual(["Breakfast", "Lunch", "Dinner", "Snack"]);
    expect(group![1].match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it("says what is wrong with an address in the app's own words, not in the browser's bubble", () => {
    expect(linkProblem("notalink")).toEqual({ code: "bad_link", message: "Paste the full address of a recipe page." });
    expect(linkProblem("not a link")).not.toBeNull();
    for (const good of ["https://www.budgetbytes.com/lentil-soup/", "budgetbytes.com/lentil-soup"]) expect(linkProblem(good)).toBeNull();
    const status: ImportStatus = { link: { enabled: true }, photo: { enabled: false, remainingToday: 0, dailyLimit: 0 } };
    const html = draw(createElement(RecipeImportPanel, { status, savedCount: 0, onDraft: () => {}, onChecked: () => {} }));
    expect(html).toMatch(/<form[^>]*\snovalidate/i);
    expect(html).not.toContain('role="alert"');
  });

  it("puts the plan control first only when there is a week to rebuild", () => {
    const recipes = [{ id: "cr-1" }, { id: "cr-2" }] as never;
    expect(recipeRebuildPending({ customRecipes: [], recipePlanMode: "mix", recipesChanged: true })).toBe(false);
    expect(recipeRebuildPending({ customRecipes: [], recipePlanMode: null, recipesChanged: true })).toBe(false);
    expect(recipeRebuildPending({ customRecipes: recipes, recipePlanMode: "off", recipesChanged: true })).toBe(false);
    expect(recipeRebuildPending({ customRecipes: recipes, recipePlanMode: "mix", recipesChanged: false })).toBe(false);
    expect(recipeRebuildPending({ customRecipes: recipes, recipePlanMode: "mix", recipesChanged: true })).toBe(true);
    expect(recipeRebuildPending({ customRecipes: recipes, recipePlanMode: "only", recipesChanged: true })).toBe(true);
  });
});

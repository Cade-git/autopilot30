import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FastFoodCard } from "@/components/meals/FastFoodCard";
import { FilterPills } from "@/components/meals/FilterPills";
import { MealDetails } from "@/components/meals/MealDetails";
import { MealLibraryCard } from "@/components/meals/MealLibraryCard";
import { MealSheet } from "@/components/meals/MealSheet";
import { dayPillText, hrefForView, MEALS_VIEWS, mootTags, scrollEdges, tabAfterKey, viewFromSearch, viewNamedBy, viewOnArrival } from "@/components/meals/mealsView";
import { addCardMode } from "@/components/meals/MyRecipes";
import { PillFade } from "@/components/meals/PillFade";
import { firstStep, onlyLinks, rememberedStatus } from "@/components/meals/RecipeImport";
import { recipeRebuildPending } from "@/components/meals/RecipePlanControl";
import { libraryMeal } from "@/lib/data/library";
import { MEAL_PHOTO_WANTED } from "@/lib/data/mealPhotoIds";
import { MEALS } from "@/lib/data/meals";
import { FAST_FOOD } from "@/lib/data/fastFood";
import type { ImportStatus } from "@/lib/recipeImport";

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
    // The heart is its own button, outside the first, and says what it will do.
    const rest = html.replace(opener![0], "");
    expect(rest).toContain(`aria-label="Remove ${meal.name} from favorites"`);
    expect(rest).toContain('aria-pressed="true"');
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

describe("a recipe, wherever it is read", () => {
  it("shows the large photo only where it is asked for, and never an empty box", () => {
    expect(draw(createElement(MealDetails, { meal }))).not.toContain("<img");
    expect(draw(createElement(MealDetails, { meal, hero: true }))).toContain(`src="/meals/${meal.id}.webp"`);
    const noPhoto = libraryMeal([...MEAL_PHOTO_WANTED][0])!;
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
  const status = (link: boolean, photo: boolean, video: boolean): ImportStatus => ({
    link: { enabled: link },
    photo: { enabled: photo, remainingToday: 3, dailyLimit: 3 },
    video: { enabled: video, remainingToday: 1, dailyLimit: 1, maxSeconds: 90, maxMb: 50 },
  });
  const nothing = { sharedVideo: false, sharedLink: false, sharedPhotos: false, justSaved: false };

  it("goes straight to the link field when a link is the only way in", () => {
    expect(onlyLinks(status(true, false, false))).toBe(true);
    expect(firstStep(status(true, false, false), nothing)).toBe("link");
    // With a second way in there is a choice to make, so the choices are shown.
    expect(onlyLinks(status(true, true, false))).toBe(false);
    expect(firstStep(status(true, true, false), nothing)).toBe("choose");
    expect(firstStep(status(true, false, true), nothing)).toBe("choose");
    expect(firstStep(status(false, true, false), nothing)).toBe("choose");
  });

  it("still opens on whatever was shared from the phone", () => {
    expect(firstStep(status(true, true, true), { ...nothing, sharedVideo: true })).toBe("video");
    expect(firstStep(status(true, true, false), { ...nothing, sharedLink: true })).toBe("link");
    expect(firstStep(status(true, true, false), { ...nothing, sharedLink: true, sharedPhotos: true })).toBe("choose");
    expect(firstStep(status(true, true, false), { ...nothing, justSaved: true })).toBe("link");
    expect(firstStep(status(false, true, false), { ...nothing, justSaved: true })).toBe("choose");
  });

  it("shows the last answer about importing only to the person it was for", () => {
    const answer = status(true, false, false);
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

  it("keeps the protein-per-100-kcal figure in one piece when the line wraps", () => {
    const order = FAST_FOOD[0];
    const html = draw(createElement(FastFoodCard, { order, action: "Use this", onAction: () => {} }));
    const whole = html.match(/<span class="whitespace-nowrap">([^<]*(?:<!-- -->)?[^<]*)<\/span>/g) ?? [];
    expect(whole.map(words).some((piece) => /^[\d.]+ g per 100 kcal$/.test(piece))).toBe(true);
    expect(words(html)).toMatch(new RegExp(`approx\\. ${order.calories} kcal · ${order.proteinG} g protein · [\\d.]+ g per 100 kcal`));
  });
});

describe("My Recipes", () => {
  it("opens the add card in full for a first recipe, and as its buttons once recipes are saved", () => {
    expect(addCardMode(null, 0)).toBe("paste");
    expect(addCardMode(null, 1)).toBeNull();
    expect(addCardMode(null, 12)).toBeNull();
    // What was picked stays picked, with or without recipes.
    expect(addCardMode("manual", 0)).toBe("manual");
    expect(addCardMode("paste", 3)).toBe("paste");
    expect(addCardMode("manual", 3)).toBe("manual");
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

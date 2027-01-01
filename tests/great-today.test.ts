import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { person, START } from "./foodState";
import type { AppState } from "@/lib/types";

/** What the store hands the screen. Each test sets the state and the date it needs. */
const app = vi.hoisted(() => ({ state: null as unknown, today: "2027-01-04" }));
vi.mock("@/lib/store", () => ({
  useApp: () => ({ ...app, checked: true, sessionKnown: true, accountEmail: "someone@example.com", accountUser: { id: "user-1" }, commitOnboarding: () => {} }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/today", useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));

import TodayPage from "@/components/screens/Today";
import { BonusWorkoutSheet } from "@/components/today/BonusWorkoutSheet";
import { DayDoneBanner } from "@/components/today/DayDoneBanner";
import { DinnerPreview, UndoLine } from "@/components/today/DinnerPreview";
import { MealCard, MealRow } from "@/components/today/MealCard";
import { OffPlanSheet } from "@/components/today/OffPlanSheet";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { TodayMacros } from "@/components/today/TodayMacros";
import { WaterCard } from "@/components/today/WaterCard";
import { isSameWeight, WeighInCard } from "@/components/today/WeighInCard";
import { WeekSheet } from "@/components/today/WeekSheet";
import { CARD_INSET, CARD_PAD, cardIsAbove, DAY_PILLS_FIT_CLASS, dayPillsFit, dinnerLine, HERO_NAME_CLASS, heroNameSize, recipeEndScrollTop, showDayPills } from "@/components/today/todayLayout";
import { addDays } from "@/lib/dates";
import { ateSomethingElse } from "@/lib/kitchen";
import { ESTIMATES } from "@/lib/offPlan";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/library";
import { getMeal } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { createSameSpotGuard, SAME_SPOT_MS } from "@/lib/ui/sameSpotGuard";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const draw = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
/** Where each of these first appears, to compare the order things come in. */
const order = (html: string, ...marks: string[]) => marks.map((mark) => {
  const at = html.indexOf(mark);
  if (at < 0) throw new Error(`not on the screen: ${mark}`);
  return at;
});
const inOrder = (places: number[]) => places.every((at, i) => i === 0 || places[i - 1] < at);
/** The opening tag that carries a class or an attribute. */
const tag = (html: string, mark: string) => html.slice(html.lastIndexOf("<", html.indexOf(mark)), html.indexOf(">", html.indexOf(mark)) + 1);

const s = person();
const today = s.plan[0];
const sizeOf = (slot: (typeof today.meals)[number]["slot"]) => dayPortions(today, s.targets!.calorieTarget, s.targets!.proteinFloorG)[slot];
const card = (planned = today.meals[0], extra: Partial<Parameters<typeof MealCard>[0]> = {}) => draw(createElement(MealCard, {
  planned, size: sizeOf(planned.slot), eater: { dislikes: [], diet: "everything" },
  onSwap: () => {}, onToggleEaten: () => {}, onSomethingElse: () => {}, onUsePlanned: () => {}, ...extra,
}));

describe("the meal to eat now", () => {
  it("puts Mark Eaten right under the meal, before anything that can grow or arrive late", () => {
    const html = card();
    expect(inOrder(order(html, getMeal(today.meals[0].mealId).name, "Mark Eaten", "How to make it", "Swap Meal", "I ate something else"))).toBe(true);
  });
  it("has one filled button, and it says what it will do", () => {
    const html = card();
    expect(html.match(/btn-action/g)).toHaveLength(1);
    expect(tag(html, "btn-action")).toContain('aria-pressed="false"');
    const eaten = card({ ...today.meals[0], eaten: true });
    expect(eaten).not.toContain("btn-action");
    expect(eaten).toContain('aria-pressed="true"');
    expect(eaten).toContain("Eaten");
  });
  it("loads its photo first, and names it for a screen reader", () => {
    const img = tag(card(), "<img");
    expect(img).toContain('loading="eager"');
    expect(img).toContain('fetchPriority="high"');
    expect(img).toContain(`alt="${getMeal(today.meals[0].mealId).name}"`);
  });
  it("keeps the note for a meal cooked twice on the card, under the button, in Legal's words", () => {
    const cook = s.plan.flatMap((d) => d.meals).find((m) => m.batchRole === "cook")!;
    const html = card(cook);
    expect(inOrder(order(html, "Mark Eaten", "Cook 2 · save 1 for tomorrow", "Refrigerate the extra portion within 2 hours of cooking.", "How to make it"))).toBe(true);
  });
  it("keeps each figure with its unit, and never ends a line on a lone dot", () => {
    const meal = getMeal(today.meals[0].mealId);
    const line = `${Math.round(meal.calories * sizeOf("breakfast").portion)} kcal · ${Math.round(meal.proteinG * sizeOf("breakfast").portion)} g protein`;
    const html = card();
    // The words are unchanged.
    expect(html.replace(/<[^>]+>/g, "")).toContain(line);
    // Each figure is one unbreakable piece, and the dot starts the second piece: a break can only come before it.
    const [kcal, protein] = line.split(" · ");
    expect(html).toContain(`<span class="whitespace-nowrap">${kcal}</span> <span class="whitespace-nowrap">· ${protein}</span>`);
    const order = card({ ...today.meals[0], fastFoodOrderId: ESTIMATES[1].id });
    expect(order).toMatch(/<span class="whitespace-nowrap">approx\. \d+ kcal<\/span> <span class="whitespace-nowrap">· \d+ g protein<\/span>/);
  });
  it("never cuts a long name short: it is set smaller instead", () => {
    expect([heroNameSize("Fish Florentine"), heroNameSize("a".repeat(28)), heroNameSize("a".repeat(29)), heroNameSize("a".repeat(40)), heroNameSize("a".repeat(41))]).toEqual(["short", "short", "medium", "medium", "long"]);
    expect(new Set(Object.values(HERO_NAME_CLASS)).size).toBe(3);
    const longest = [...MEALS].sort((a, b) => b.name.length - a.name.length)[0];
    const html = card({ ...today.meals[0], mealId: longest.id });
    expect(html).toContain(`>${longest.name}</h3>`);
    expect(tag(html, 'id="meal-now"')).not.toMatch(/truncate|line-clamp/);
  });
  it("leaves out Swap on a day that is over, and offers the way back from an order", () => {
    expect(card(today.meals[0], { onSwap: undefined })).not.toContain("Swap Meal");
    expect(card(today.meals[0], { onSwap: undefined })).toContain("I ate something else");
  });
  it("gives every control a 44px target", () => {
    const html = card();
    for (const button of html.match(/<button[^>]*>/g)!) expect(button).toMatch(/min-h-11|min-h-\[52px\]|size-11/);
  });
});

describe("a meal that was something else, on the card", () => {
  const words = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/&amp;/g, "&");
  const eaten = (id: string, extra: Partial<Parameters<typeof MealCard>[0]> = {}) => card({ ...today.meals[0], eaten: true, fastFoodOrderId: id }, extra);
  const row = (id: string) => draw(createElement("ul", null, createElement(MealRow, { planned: { ...today.meals[0], eaten: true, fastFoodOrderId: id }, onOpen: () => {}, onToggleEaten: () => {} })));
  const order = FAST_FOOD.find((o) => o.tip)!;
  const light = { ...sizeOf("breakfast"), shortfallKcal: 120 };

  it("shows only the meal's name for the three sizes, which may have been eaten at home, and describes the size without calling it a tip", () => {
    for (const estimate of ESTIMATES) {
      const text = words(eaten(estimate.id));
      expect(text).toContain(estimate.tip);
      expect(text).not.toMatch(/Tip:|eating out/);
    }
  });
  it("keeps 'eating out' and the tip for a fast-food order", () => {
    expect(words(eaten(order.id))).toContain("· eating out");
    expect(words(eaten(order.id))).toContain(`Tip: ${order.tip}`);
  });
  it("does not set the tip in link blue, because nothing happens when it is tapped", () => {
    const html = eaten(ESTIMATES[0].id);
    const line = html.slice(html.lastIndexOf("<p", html.indexOf(ESTIMATES[0].tip!)), html.indexOf(ESTIMATES[0].tip!));
    expect(line).toContain("text-muted");
    expect(line).not.toMatch(/text-(action|link)/);
  });
  it("draws a shop for a fast-food order and a fork and knife for a size", () => {
    expect(row(order.id)).toContain("lucide-store");
    expect(row(ESTIMATES[0].id)).toContain("lucide-utensils");
    expect(row(ESTIMATES[0].id)).not.toContain("lucide-store");
  });
  it("asks for a snack only while the rest of the day has not been resized", () => {
    expect(words(eaten(ESTIMATES[0].id, { size: light }))).toContain("This is about 120 kcal lighter than your planned breakfast. Add a snack to stay on plan.");
    expect(words(eaten(ESTIMATES[0].id, { size: light, dayAdjusted: true }))).not.toContain("lighter than your planned");
  });
});

describe("the note on a leftover lunch", () => {
  const leftover = s.plan.flatMap((d) => d.meals).find((m) => m.batchRole === "leftover")!;
  const cook = s.plan.flatMap((d) => d.meals).find((m) => m.batchRole === "cook")!;
  const row = (planned: typeof leftover) => draw(createElement("ul", null, createElement(MealRow, { planned, onOpen: () => {}, onToggleEaten: () => {} })));
  it("keeps Legal's words, and is plain text on a phone, where it needs two lines", () => {
    for (const html of [row(leftover), card(leftover)]) {
      expect(html).toContain("Leftover from last night · reheat until steaming hot (165°F)");
      expect(html).toContain("max-sm:[&amp;&gt;span&gt;span]:bg-transparent");
    }
    // The short one fits one line everywhere and stays a label.
    expect(row(cook)).not.toContain("bg-transparent");
  });
});

describe("one left edge down the page", () => {
  it("gives every card the same inner padding: 20px from 360px wide, 16px under", () => {
    expect(CARD_PAD.replaceAll("!", "").replaceAll("p-", "px-")).toBe(CARD_INSET);
    app.state = s;
    app.today = START;
    const cards = [
      draw(createElement(StepsCard, { steps: undefined, target: 8000, done: false, isToday: true, onChange: () => {}, onToggleDone: () => {} })),
      draw(createElement(WeighInCard, { weightKg: undefined, units: "imperial", onSave: () => {}, onRemove: () => {} })),
      draw(createElement(WaterCard, { date: START, onSaid: () => {} })),
    ];
    for (const html of cards) for (const rule of CARD_PAD.split(" ")) expect(tag(html, "surface-card")).toContain(rule);
    const extras = draw(createElement(OptionalExtras, { date: START, dayNumber: 1, onSaid: () => {} }));
    for (const rule of CARD_INSET.split(" ")) expect(tag(extras, ">Optional extras<")).toContain(rule);
  });
});

describe("water", () => {
  const water = (waterOz: number) => {
    app.state = { ...s, logs: { [START]: { date: START, waterOz, waterAdds: waterOz ? [waterOz] : [] } } };
    app.today = START;
    return draw(createElement(WaterCard, { date: START, onSaid: () => {} }));
  };
  it("shows Undo only once there is water to take back, and holds its place so nothing moves", () => {
    expect(tag(water(0), ">Undo<")).toContain('disabled=""');
    expect(tag(water(0), ">Undo<")).toContain("disabled:invisible");
    expect(tag(water(16), ">Undo<")).not.toContain('disabled=""');
    for (const oz of [0, 16]) expect(tag(water(oz), ">Undo<")).toContain("min-h-11");
  });
});

describe("the weigh-in card", () => {
  const button = (html: string) => tag(html, 'type="submit"');
  it("has nothing to press while the number is the saved one", () => {
    const saved = draw(createElement(WeighInCard, { weightKg: 81.6, units: "imperial", heightCm: 175, onSave: () => {}, onRemove: () => {} }));
    expect(saved).toContain(">Update</button>");
    expect(button(saved)).toContain('disabled=""');
  });
  it("compares the numbers, not how they are written", () => {
    expect(isSameWeight("180", "180.0")).toBe(true);
    expect(isSameWeight("180.5", "180.0")).toBe(false);
    expect(isSameWeight("", "")).toBe(false);
    expect(isSameWeight("180", "")).toBe(false);
  });
});

describe("the other meals of the day", () => {
  const row = (planned = today.meals[1]) => draw(createElement("ul", null, createElement(MealRow, { planned, onOpen: () => {}, onToggleEaten: () => {} })));
  it("names the meal once for a screen reader: the photo is decoration beside the name", () => {
    const html = row();
    const name = getMeal(today.meals[1].mealId).name;
    expect(tag(html, "<img")).toContain('alt=""');
    expect(html).toContain(`aria-label="${name} eaten"`);
    expect(html.split(`>${name}<`)).toHaveLength(2);
  });
  it("says whether a meal is eaten with a pressed state, not with color alone", () => {
    const name = getMeal(today.meals[1].mealId).name;
    expect(tag(row(), `aria-label="${name} eaten"`)).toContain('aria-pressed="false"');
    expect(tag(row({ ...today.meals[1], eaten: true }), `aria-label="${name} eaten"`)).toContain('aria-pressed="true"');
  });
  it("keeps Legal's note for a meal cooked twice on its row", () => {
    const cook = s.plan.flatMap((d) => d.meals).find((m) => m.batchRole === "cook")!;
    expect(row(cook)).toContain("Refrigerate the extra portion within 2 hours of cooking.");
  });
  it("gives the cooked-twice note the whole width of the row: it is a line of its own after the heart and the check", () => {
    const cook = s.plan.flatMap((d) => d.meals).find((m) => m.batchRole === "cook")!;
    const html = row(cook);
    const name = getMeal(cook.mealId).name;
    expect(inOrder(order(html, `>${name}<`, "to favorites", `aria-label="${name} eaten"`, "Cook 2 · save 1 for tomorrow", "Refrigerate the extra portion within 2 hours of cooking."))).toBe(true);
    // The line is not inside the button that holds the photo and the name, which is only as wide as the name column.
    const open = html.slice(html.indexOf("<button"), html.indexOf("</button>"));
    expect(open).toContain(`>${name}<`);
    expect(open).not.toContain("Cook 2");
    // One button opens the meal; with the heart and the check that makes three, and the photo is not a fourth.
    expect(html.match(/<button/g)).toHaveLength(3);
    // A plain row has no such line.
    expect(row()).not.toContain('data-row-notes=""');
  });
  it("offers Undo on the row of a meal that was not the planned one, where the heart is on other rows", () => {
    const html = draw(createElement("ul", null, createElement(MealRow, { planned: { ...today.meals[1], eaten: true, fastFoodOrderId: ESTIMATES[1].id }, onOpen: () => {}, onToggleEaten: () => {}, onUndo: () => {} })));
    const undo = tag(html, 'aria-label="Undo: put your planned lunch back"');
    expect(undo).toMatch(/^<button/);
    expect(undo).toContain("min-h-11");
    expect(undo).toContain("min-w-11");
    expect(html).toContain(">Undo</button>");
    expect(html).not.toContain("to favorites");
    expect(inOrder(order(html, "Something else", ">Undo</button>", 'aria-label="Something else eaten"'))).toBe(true);
    // No Undo on a planned meal.
    expect(row()).not.toContain("Undo");
    expect(row()).toContain("to favorites");
  });
});

describe("tonight's dinner in one line", () => {
  const dinner = today.meals.find((m) => m.slot === "dinner")!;
  const eatenDay = { ...today, meals: today.meals.map((m) => (m.slot === "dinner" ? { ...m, eaten: true } : m)) };
  const text = (html: string) => html.replace(/<[^>]+>/g, "");
  it("is there for as long as a meal is on the card, so the card under it never moves", () => {
    expect(dinnerLine(today, "breakfast")).toEqual({ planned: dinner, state: "next" });
    expect(dinnerLine(today, "lunch")).toEqual({ planned: dinner, state: "next" });
    expect(dinnerLine(today, "dinner")).toEqual({ planned: dinner, state: "shown" });
    expect(dinnerLine(eatenDay, "snack")?.state).toBe("eaten");
    // Looking at a dinner that is already eaten is still looking at dinner.
    expect(dinnerLine(eatenDay, "dinner")?.state).toBe("shown");
  });
  it("goes away only when no meal is on the card, or the day has no dinner", () => {
    expect(dinnerLine(today, undefined)).toBeNull();
    expect(dinnerLine({ ...today, meals: today.meals.filter((m) => m.slot !== "dinner") }, "breakfast")).toBeNull();
  });
  it("is one button that says the meal and its name, with words that are already in the app", () => {
    const html = draw(createElement(DinnerPreview, { planned: dinner, state: "next", onOpen: () => {} }));
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(text(html)).toBe(`Dinner · ${getMeal(dinner.mealId).name}`);
    expect(tag(html, "<button")).toContain('aria-pressed="false"');
    expect(tag(html, "<img")).toContain('alt=""');
  });
  it("never cuts the name with an ellipsis on one line: a long one takes a second line in the same height", () => {
    const html = draw(createElement(DinnerPreview, { planned: dinner, state: "next", onOpen: () => {} }));
    expect(html).not.toMatch(/[" ]truncate[" ]/);
    expect(html).toContain("line-clamp-2");
    // One fixed height in every state.
    for (const state of ["next", "shown", "eaten"] as const) {
      expect(draw(createElement(DinnerPreview, { planned: dinner, state, onOpen: () => {} }))).toMatch(/data-dinner-preview="[a-z]+" class="[^"]*\bh-11\b/);
    }
  });
  it("is a pressed button with a way back while they look at dinner early, and plain words when dinner is simply next", () => {
    const peek = draw(createElement(DinnerPreview, { planned: dinner, state: "shown", onOpen: () => {}, onBack: () => {} }));
    expect(tag(peek, "<button")).toContain('aria-pressed="true"');
    const next = draw(createElement(DinnerPreview, { planned: dinner, state: "shown", onOpen: () => {} }));
    expect(next).not.toContain("<button");
    expect(text(next)).toBe(`Dinner · ${getMeal(dinner.mealId).name}`);
  });
  it("says a finished dinner is eaten in words for a screen reader, not with the check mark alone", () => {
    const html = draw(createElement(DinnerPreview, { planned: { ...dinner, eaten: true }, state: "eaten", onOpen: () => {} }));
    expect(text(html)).toBe(`Dinner · ${getMeal(dinner.mealId).name} eaten`);
    expect(html.match(/<button/g)).toHaveLength(1);
  });
});

describe("Undo under the date on a short phone, right after a meal that was something else", () => {
  const html = draw(createElement(UndoLine, { slot: "breakfast", onUndo: () => {} }));
  it("says what happened in the words of the row under the meals, with one Undo button", () => {
    expect(html.replace(/<[^>]+>/g, "")).toBe("You ate something else for breakfast.Undo");
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(tag(html, ">Undo<")).toContain('aria-label="Undo: put your planned breakfast back"');
    expect(tag(html, ">Undo<")).toContain("min-h-11");
  });
  it("takes the dinner line's place and height, so the card under it does not move", () => {
    const dinner = draw(createElement(DinnerPreview, { planned: today.meals.find((m) => m.slot === "dinner")!, state: "next", onOpen: () => {} }));
    const frame = (markup: string) => /class="([^"]*)"/.exec(markup)![1].split(" ");
    for (const rule of ["hidden", "h-11", "[@media(max-height:739px)]:flex", "lg:!hidden", "min-[360px]:mt-2"]) {
      expect(frame(html)).toContain(rule);
      expect(frame(dinner)).toContain(rule);
    }
  });
});

describe("the time of a slow dish", () => {
  it("goes to a new line after the comma only", () => {
    const dish = (name: string) => card({ ...today.meals[0], mealId: MEALS.find((m) => m.name === name)!.id });
    const parts = (html: string) => [...html.matchAll(/<span class="inline-block">([^<]*)<\/span>/g)].map((m) => m[1]);
    const roast = dish("Pot Roast with Potatoes and Carrots");
    expect(parts(roast)).toEqual(["30 min hands-on,", "3 hr 15 min in all"]);
    expect(roast.replace(/<[^>]+>/g, "")).toContain("30 min hands-on, 3 hr 15 min in all");
    expect(parts(dish("Overnight Oats"))).toEqual(["5 min,", "then overnight"]);
  });
});

describe("the day header", () => {
  const header = (currentDay: number, followed = 0, viewing = currentDay) => draw(createElement(StreakHeader, { day: s.plan[viewing - 1], currentDay, finished: false, followed, onChangeDay: () => {} }));
  it("has no row of day pills on day 1, when there is no day to go back to", () => {
    expect(showDayPills(1)).toBe(false);
    expect(header(1)).not.toContain('aria-label="Plan day"');
    // The arrows are still there, and say what they do.
    expect(header(1)).toContain('aria-label="Previous day"');
    expect(header(1)).toContain('aria-label="Next day"');
  });
  it("says on day 30 that it is the last one, in the line that is there every day", () => {
    const line = (currentDay: number, viewing?: number) => header(currentDay, 0, viewing).replace(/<[^>]+>/g, " ");
    expect(line(29)).toContain("Today · ");
    expect(line(30)).toContain("Last day · ");
    expect(line(30)).not.toContain("Today · ");
    expect(line(30, 29)).toContain("Looking back · ");
  });
  it("always shows seven days: the last ones to go back to, and the day on screen", () => {
    const row = (currentDay: number, viewing = currentDay) => {
      const html = header(currentDay, 0, viewing);
      const pills = [...html.slice(html.indexOf('aria-label="Plan day"')).matchAll(/<button([^>]*)>(.*?)<\/button>/g)];
      return pills.map(([, attrs, inside]) => inside.replace(/<[^>]+>/g, "") + (attrs.includes('aria-pressed="true"') ? "*" : attrs.includes("disabled") ? "x" : "")).join(" ");
    };
    expect(row(2)).toBe("1 2* 3x 4x 5x 6x 7x");
    expect(row(7)).toBe("1 2 3 4 5 6 7*");
    expect(row(8)).toBe("2 3 4 5 6 7 8*");
    expect(row(15)).toBe("9 10 11 12 13 14 15*");
    expect(row(30)).toBe("24 25 26 27 28 29 30*");
    expect(row(8, 7)).toBe("2 3 4 5 6 7* 8");
    expect(row(8, 1)).toBe("1* 2 3 4 5 6 7");
    expect(row(20, 10)).toBe("10* 11 12 13 14 15 16");
  });
  it("switches off the days still to come, from day 2", () => {
    expect(showDayPills(2)).toBe(true);
    const html = header(3);
    const pills = html.slice(html.indexOf('aria-label="Plan day"')).match(/<button[^>]*>/g)!;
    expect(pills).toHaveLength(7);
    expect(pills.map((pill) => pill.includes("disabled"))).toEqual([false, false, false, true, true, true, true]);
    expect(pills.filter((pill) => pill.includes('aria-pressed="true"'))).toHaveLength(1);
    for (const pill of pills) expect(pill).toContain("min-h-11");
  });
  it("keeps the row of day pills for screens at least 360px wide and 740px tall, and says so to the browser in the same numbers", () => {
    expect([dayPillsFit(320, 568), dayPillsFit(359, 800), dayPillsFit(375, 553), dayPillsFit(375, 667), dayPillsFit(390, 739)]).toEqual([false, false, false, false, false]);
    expect([dayPillsFit(360, 740), dayPillsFit(1366, 650), dayPillsFit(390, 844), dayPillsFit(430, 932), dayPillsFit(768, 1024), dayPillsFit(1280, 800)]).toEqual([true, true, true, true, true, true]);
    // The style rules hide the row one pixel under each limit, so the two cannot drift apart.
    const narrow = Number(/max-\[(\d+)px\]:hidden/.exec(DAY_PILLS_FIT_CLASS)![1]);
    const short = Number(/max-height:(\d+)px\)_and_\(max-width:1023px\)\]:hidden/.exec(DAY_PILLS_FIT_CLASS)![1]);
    expect([dayPillsFit(narrow, 2000), dayPillsFit(narrow + 1, 2000), dayPillsFit(1023, short), dayPillsFit(1024, short)]).toEqual([false, true, false, true]);
    expect([dayPillsFit(1000, short), dayPillsFit(1000, short + 1)]).toEqual([false, true]);
    // The row carries those rules; the arrows do not, so every day stays reachable on a small screen.
    const html = header(3);
    for (const rule of DAY_PILLS_FIT_CLASS.split(" ")) expect(tag(html, 'aria-label="Plan day"')).toContain(rule);
    expect(tag(html, 'aria-label="Previous day"')).not.toContain("hidden");
    expect(tag(html, 'aria-label="Next day"')).not.toContain("hidden");
  });
  it("has one title, and says how many days were followed in full to a screen reader", () => {
    const html = header(5, 3);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("3 days followed");
    expect(header(5, 1).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("1 day followed");
    expect(header(5, 0)).not.toContain("followed");
  });
  it("does not fade the count in each time the screen opens, only when it arrives", () => {
    expect(tag(header(5, 3), "bg-brand-tint")).not.toContain("animate-fade");
  });
});

describe("steps", () => {
  const steps = (props: Partial<Parameters<typeof StepsCard>[0]>) => draw(createElement(StepsCard, { steps: undefined, target: 8000, done: false, isToday: true, onChange: () => {}, onToggleDone: () => {}, ...props }));
  it("offers Hit goal with the app's own check icon", () => {
    const html = steps({});
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Hit goal");
    expect(html).not.toContain("✓");
    expect(html.slice(html.indexOf("<button"))).toContain("<svg");
  });
  it("shows a reached goal as a quiet mark with nothing to press, never as a second filled button", () => {
    const html = steps({ steps: 8200, done: true });
    expect(html).toContain("Steps done");
    expect(html).not.toContain("btn-action");
    expect(html.match(/<button/g)).toBeNull();
  });
  it("still lets a goal that was ticked by hand be taken back", () => {
    const html = steps({ steps: 3000, done: true });
    expect(html.match(/<button[^>]*aria-pressed="true"/g)).toHaveLength(1);
    expect(html).not.toContain("btn-action");
  });
});

describe("sheets on Today", () => {
  const routineSheet = () => draw(createElement(BonusWorkoutSheet, { dayNumber: 1, done: false, mode: "home", onMode: () => {}, onToggle: () => {}, onSave: () => {}, onClose: () => {} }));
  it("opens the workout sheet on the safety note, and keeps both buttons in a footer that stays in view", () => {
    const html = routineSheet();
    const foot = html.indexOf("data-sheet-foot");
    expect(foot).toBeGreaterThan(0);
    const [note, said, start, mark] = order(html, "Stop if you feel pain", "Walks count, and you can mark this done after your own workout. Skipping extras is always fine.", "Start Workout", "Mark Workout Done");
    expect(note).toBeLessThan(said);
    expect(said).toBeLessThan(foot);
    expect(start).toBeGreaterThan(foot);
    expect(mark).toBeGreaterThan(foot);
    // A solid footer: nothing behind it can be read through it.
    expect(tag(html, "data-sheet-foot")).toContain("bg-surface");
  });
  it("shows a workout marked done in the same footer row, with Undo beside it, so the footer never grows", () => {
    const done = draw(createElement(BonusWorkoutSheet, { dayNumber: 1, done: true, mode: "home", onMode: () => {}, onToggle: () => {}, onSave: () => {}, onClose: () => {} }));
    const foot = done.slice(done.indexOf("data-sheet-foot"));
    expect(inOrder(order(foot, "Start Workout", "Marked Done", "Undo"))).toBe(true);
    expect(foot).not.toContain("Mark Workout Done");
    expect(tag(foot, "Marked Done").length).toBeGreaterThan(0);
    expect(foot).toContain('role="status"');
    // Two buttons either way.
    expect(foot.match(/<button/g)).toHaveLength(2);
    expect(routineSheet().slice(routineSheet().indexOf("data-sheet-foot")).match(/<button/g)).toHaveLength(2);
  });
  it("keeps Grocery list in view under the week, with every dinner's whole name", () => {
    const html = draw(createElement(WeekSheet, { plan: s.plan, today: START, onClose: () => {} }));
    const foot = html.indexOf("data-sheet-foot");
    expect(html.indexOf('href="/groceries?week=')).toBeGreaterThan(foot);
    expect(html.indexOf("See every meal")).toBeLessThan(foot);
    for (const day of s.plan.slice(0, 7)) {
      const dinner = day.meals.find((m) => m.slot === "dinner")!;
      expect(html).toContain(`>${getMeal(dinner.mealId).name}<`);
    }
    expect(html).not.toMatch(/truncate|line-clamp/);
  });
  it("offers three sizes and fast food for a meal that was not the planned one, with no Back on the first view", () => {
    app.state = s;
    app.today = START;
    const html = draw(createElement(OffPlanSheet, { state: s as never, date: START, slot: "lunch", onClose: () => {} }));
    expect(html.match(/about \d+ kcal/g)).toHaveLength(3);
    expect(html).toContain("Fast food");
    expect(html).not.toContain("data-sheet-foot");
  });
});

describe("contrast on Today", () => {
  const css = read("app/globals.css");
  const luminance = (token: string) => {
    const channels = new RegExp(`--${token}: (\\d+) (\\d+) (\\d+)`).exec(css)!.slice(1).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const ratio = (text: string, back: string) => {
    const [dark, light] = [luminance(text), luminance(back)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };
  it("uses the darker blue for words on the pale blue tint", () => {
    expect(ratio("link", "pale")).toBeGreaterThanOrEqual(4.5);
    const banner = draw(createElement(DayDoneBanner, { done: { title: "Day 1 complete. EasyLean on.", complete: true } }));
    expect(banner).toContain("text-link");
    expect(banner).not.toContain("text-action");
    const streak = draw(createElement(StreakHeader, { day: s.plan[1], currentDay: 2, finished: false, followed: 1, onChangeDay: () => {} }));
    expect(tag(streak, "bg-brand-tint")).toContain("text-link");
    const done = draw(createElement(StepsCard, { steps: 9000, target: 8000, done: true, isToday: true, onChange: () => {}, onToggleDone: () => {} }));
    expect(tag(done, "data-steps-done")).toContain("text-link");
  });
  it("sets the totals line in a grey that can be read", () => {
    expect(ratio("muted", "surface")).toBeGreaterThanOrEqual(4.5);
    const html = draw(createElement(TodayMacros, { day: today, calorieTarget: s.targets!.calorieTarget }));
    // The words are unchanged.
    expect(html.replace(/<[^>]+>/g, "")).toContain("0 kcal · 0 g protein · Auto-calculated");
    // Each figure keeps its unit and "Auto-calculated" is never split at the hyphen. Under 360px it has a line of its own, without the dot.
    expect(html).toContain('<span class="whitespace-nowrap">0 kcal</span> <span class="whitespace-nowrap">· 0 g protein</span> <span class="whitespace-nowrap max-[359px]:block"><span class="max-[359px]:hidden">· </span>Auto-calculated</span>');
    expect(html).not.toMatch(/text-detail|text-dot/);
  });
});

describe("a double tap on Mark Eaten", () => {
  it("does not mark the next meal, whose button now sits in the same place", () => {
    let now = 1000;
    const guard = createSameSpotGuard(() => now);
    expect(guard.tap("d1-breakfast", true)).toBe(true);
    now += 90;
    expect(guard.tap("d1-lunch", true)).toBe(false);
    now += SAME_SPOT_MS;
    expect(guard.tap("d1-lunch", true)).toBe(true);
  });
  it("is still what the screen puts in front of the store", () => {
    expect(read("components/screens/Today.tsx")).toContain("sameSpot.current.tap(");
  });
});

describe("closing the recipe from its end", () => {
  it("brings the top of the card back under the top bar, and never scrolls past the top of the page", () => {
    // The card top is 1,145px above the screen, the page is 1,338px down, the top bar ends at 57px.
    expect(recipeEndScrollTop(-1145, 1338, 57)).toBe(124);
    expect(recipeEndScrollTop(-40, 30, 57)).toBe(0);
  });
  it("leaves the page where it is when the card top is in view already", () => {
    expect(recipeEndScrollTop(120, 400, 57)).toBeNull();
  });
});

describe("opening a meal from its row", () => {
  it("scrolls only when the card is hidden under the top bar", () => {
    expect(cardIsAbove(40, 57)).toBe(true);
    expect(cardIsAbove(-300, 104)).toBe(true);
    expect(cardIsAbove(57, 57)).toBe(false);
    expect(cardIsAbove(201, 57)).toBe(false);
  });
});

describe("the whole Today screen", () => {
  const screen = (state: AppState, date = START) => {
    app.state = state;
    app.today = date;
    return draw(createElement(TodayPage));
  };
  const withDay = (state: AppState, dayNumber: number, change: (day: AppState["plan"][number]) => AppState["plan"][number]) => ({ ...state, plan: state.plan.map((d) => (d.dayNumber === dayNumber ? change(d) : d)) });

  it("answers what to eat now first: the meal and Mark Eaten come before the rings, the totals and everything else", () => {
    const html = screen(s);
    expect(inOrder(order(html, "<h1", "Mark Eaten", "Eating out?", "Meals: jump to card", "Today&#x27;s totals", 'id="steps"', 'id="weigh-in"', 'aria-label="Optional extras"'))).toBe(true);
  });
  it("puts what counts toward the day before what is optional", () => {
    const html = screen(s);
    expect(inOrder(order(html, 'id="steps"', 'id="weigh-in"', "Optional water", "Bonus workout"))).toBe(true);
  });
  it("opens day 1 without the row of day pills, and day 2 with it", () => {
    expect(screen(s)).not.toContain('aria-label="Plan day"');
    expect(screen(s, addDays(START, 1))).toContain('aria-label="Plan day"');
  });
  it("keeps the dinner line under the header all day, so Mark Eaten is at one height from the first meal to the last", () => {
    expect(screen(s)).toContain('data-dinner-preview="next"');
    const upToDinner = withDay(s, 1, (d) => ({ ...d, meals: d.meals.map((m) => (m.slot === "dinner" || m.slot === "snack" ? m : { ...m, eaten: true })) }));
    // Dinner is the meal on the card: the line stays, as words, with nothing to press.
    expect(tag(screen(upToDinner), 'data-dinner-preview="shown"')).toMatch(/^<p /);
    const afterDinner = withDay(s, 1, (d) => ({ ...d, meals: d.meals.map((m) => (m.slot === "snack" ? m : { ...m, eaten: true })) }));
    expect(screen(afterDinner)).toContain('data-dinner-preview="eaten"');
    // In all three the line comes before the card, and the card before everything else.
    for (const state of [s, upToDinner, afterDinner]) expect(inOrder(order(screen(state), "data-dinner-preview", "Mark Eaten", "Eating out?"))).toBe(true);
  });
  it("puts the optional extras after the weigh-in and its numbers, in the same block, so a desktop's right column carries them", () => {
    const html = screen(s);
    expect(inOrder(order(html, 'id="weigh-in"', "Target ", 'aria-label="Optional extras"'))).toBe(true);
    // One parent holds the steps card and the extras: a second column on a desktop, the same order on a phone.
    const block = html.slice(html.lastIndexOf('<div class="space-y-4 lg:row-span-2"', html.indexOf('id="steps"')));
    expect(block.indexOf('id="steps"')).toBeGreaterThan(0);
    expect(block).toContain('aria-label="Optional extras"');
  });
  it("keeps the Undo row and the day note under the meals, so Mark Eaten does not move when they appear", () => {
    const html = screen(ateSomethingElse(s, START, "breakfast", { orderId: ESTIMATES[1].id }, { today: START }));
    expect(inOrder(order(html, "Mark Eaten", "Eating out?", "You ate something else for breakfast.", "Meals: jump to card"))).toBe(true);
    expect(html).toContain('aria-label="Undo: put your planned breakfast back"');
    expect(screen(s)).not.toContain("You ate something else for");
  });
  it("offers Undo twice after a meal that was something else: on that meal's row, and in the row under the meals", () => {
    const html = screen(ateSomethingElse(s, START, "breakfast", { orderId: ESTIMATES[1].id }, { today: START }));
    expect(html.match(/aria-label="Undo: put your planned breakfast back"/g)).toHaveLength(2);
    const first = html.indexOf('aria-label="Undo: put your planned breakfast back"');
    // The first one is in the list of meals, before "Eating out?"; the second is the row under the list.
    expect(first).toBeLessThan(html.indexOf("Eating out?"));
    expect(html.lastIndexOf('aria-label="Undo: put your planned breakfast back"')).toBeGreaterThan(html.indexOf("You ate something else for breakfast."));
    // The other meals keep their hearts and have no Undo.
    const meals = html.slice(html.indexOf('id="meals"'), html.indexOf("Meals: jump to card"));
    expect(meals.match(/>Undo<\/button>/g)).toHaveLength(2);
    expect(meals.match(/to favorites/g)!.length).toBeGreaterThanOrEqual(3);
  });
  it("does not ask for a snack after a lighter meal once it has resized the rest of the day", () => {
    const state = ateSomethingElse(s, START, "breakfast", { orderId: ESTIMATES[0].id }, { today: START });
    // Every other meal eaten: breakfast is the only one that can be on the card.
    const html = screen(withDay(state, 1, (d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, eaten: m.slot !== "breakfast" })) })));
    expect(html).toContain("We adjusted today to fit what you ate.");
    expect(html).toContain(ESTIMATES[0].tip);
    expect(html).not.toContain("lighter than your planned");
  });
  it("has one screen title and one filled button", () => {
    const html = screen(s);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/btn-action/g)).toHaveLength(1);
  });
  it("shows no meal card once every meal is eaten, and says the day is done at the top", () => {
    const done = { ...withDay(s, 1, (d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) })), logs: { [START]: { date: START, stepsDone: true } } };
    const html = screen(done);
    expect(html).not.toContain("Mark Eaten");
    expect(html).not.toContain("btn-action");
    expect(inOrder(order(html, 'aria-label="Day complete"', 'id="meals"', "Meals: jump to card"))).toBe(true);
  });
});

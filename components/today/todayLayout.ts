import type { DailyPlan, MealSlot, PlannedMeal } from "@/lib/types";

/**
 * The size of the meal name on Today's card. The row it sits in has a fixed height, so Mark Eaten stays where it is
 * from one meal to the next. A long name is set smaller to fit that row; it is never cut short.
 */
export function heroNameSize(name: string): "short" | "medium" | "long" {
  const length = name.trim().length;
  return length <= 28 ? "short" : length <= 40 ? "medium" : "long";
}

export const HERO_NAME_CLASS: Record<ReturnType<typeof heroNameSize>, string> = {
  short: "text-xl min-[360px]:text-[22px] sm:text-[28px]",
  medium: "text-lg min-[360px]:text-xl sm:text-2xl",
  long: "text-callout min-[360px]:text-lg sm:text-[22px]",
};

/**
 * Tonight's dinner, for the one line under the header on a short phone, where the dinner row is below the first
 * screen. The line keeps its place for as long as there is a meal on the card, so Mark Eaten is at one height all day:
 * "next" while dinner is still to come, "shown" while dinner is the meal on the card, "eaten" once it is done.
 * Nothing when no meal is on the card or the day has no dinner.
 */
export type DinnerLine = { planned: PlannedMeal; state: "next" | "shown" | "eaten" };

export function dinnerLine(day: DailyPlan, focus: MealSlot | undefined): DinnerLine | null {
  if (!focus) return null;
  const planned = day.meals.find((m) => m.slot === "dinner");
  if (!planned) return null;
  return { planned, state: focus === "dinner" ? "shown" : planned.eaten ? "eaten" : "next" };
}

/** The one inner padding of every card on Today, so their contents share a left edge down the page. */
export const CARD_PAD = "!p-4 min-[360px]:!p-5";
/** The same distance for words that stand between the cards: they line up with what is in the cards. */
export const CARD_INSET = "px-4 min-[360px]:px-5";

/** The row of day pills is for going back. On day 1 there is nowhere to go. */
export const showDayPills = (currentDay: number): boolean => currentDay > 1;

/**
 * The screens the row of day pills has room on: at least 360px wide and 740px tall, or a desktop. Under that the row pushes
 * the card's actions down into the tab bar, and the arrows beside the title do the same job.
 * DAY_PILLS_FIT_CLASS says the same thing to the browser, so the row never flashes in and out on load.
 * To show the row on every screen again: make DAY_PILLS_FIT_CLASS an empty string.
 */
export const dayPillsFit = (width: number, height: number): boolean => width >= 1024 || (width >= 360 && height >= 740);
export const DAY_PILLS_FIT_CLASS = "max-[359px]:hidden [@media(max-height:739px)_and_(max-width:1023px)]:hidden";

/** Where the top bar ends, read from the page: it is taller on a phone with a notch. */
export const topBarBottom = (): number => Math.round(document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);

/** True when the top of the meal card is hidden under the top bar or above the screen, so the page has to scroll to show it. */
export const cardIsAbove = (cardTop: number, barBottom: number): boolean => cardTop < barBottom;

/**
 * Where the page scrolls to when the recipe is closed from its end: the top of the card, a little under the top bar.
 * Null when the card top is in view already, so the page stays where it is.
 */
export function recipeEndScrollTop(cardTop: number, scrollY: number, barBottom: number, gap = 12): number | null {
  if (!cardIsAbove(cardTop, barBottom)) return null;
  return Math.max(0, Math.round(scrollY + cardTop - barBottom - gap));
}

import type { Meal, MealTag } from "@/lib/types";

/** The five views of the Meals screen, in the order of the bar. */
export const MEALS_VIEWS = [
  { id: "plan", label: "30-Day Plan" },
  { id: "library", label: "Meal Library" },
  { id: "search", label: "Food Search" },
  { id: "recipes", label: "My Recipes" },
  { id: "out", label: "Eating-Out Rescue" },
] as const;

export type MealsView = (typeof MEALS_VIEWS)[number]["id"];

const isView = (id: string | null): id is MealsView => MEALS_VIEWS.some((view) => view.id === id);

/** The view an address asks for by name, or null when it names none. `?eatingOut=1` is the older link to Eating-Out Rescue and still works. */
export function viewNamedBy(search: string): MealsView | null {
  const params = new URLSearchParams(search);
  if (params.get("eatingOut") === "1") return "out";
  const tab = params.get("tab");
  return isView(tab) ? tab : null;
}

const ASKED_KEY = "easylean:meals-view";
/** How long a tap may take to reach Meals. A request older than this belongs to a tap that led nowhere. */
const ASKED_MS = 30_000;
let asked: { view: MealsView; at: number } | null = null;
/**
 * Said by a link on another screen just before it opens Meals, so it can use the plain page that is on the device already.
 * Also kept for this browser tab, because right after a new release the tap loads the page afresh.
 */
export function askForView(view: MealsView | null) {
  asked = view && { view, at: Date.now() };
  try {
    if (asked) sessionStorage.setItem(ASKED_KEY, JSON.stringify(asked));
    else sessionStorage.removeItem(ASKED_KEY);
  } catch {
    // Blocked storage: the tap still works without a page load.
  }
}
export function askedView(): MealsView | null {
  let request = asked;
  try {
    request ??= JSON.parse(sessionStorage.getItem(ASKED_KEY) ?? "null") as typeof asked;
  } catch {
    // Blocked storage, or not ours.
  }
  const age = Date.now() - (request?.at ?? 0);
  return request && isView(request.view) && age >= 0 && age < ASKED_MS ? request.view : null;
}

/** The view an address opens on when nothing is open yet: the one it names, or the plan. */
export const viewFromSearch = (search: string): MealsView => viewNamedBy(search) ?? "plan";

/**
 * The view to show when the address changes while Meals is kept alive behind another screen.
 * A link that names a view opens that view. A plain link to Meals (the tab bar, a swipe) leaves it as it was left.
 * While the address is on another screen, nothing changes.
 */
export function viewOnArrival(pathname: string | null, search: string, current: MealsView): MealsView {
  if (pathname !== "/meals") return current;
  return viewNamedBy(search) ?? current;
}

/** The address that reopens a view. The plan is the plain address, so a link to Meals stays as it was. */
export const hrefForView = (view: MealsView) => (view === "plan" ? "/meals" : `/meals?tab=${view}`);

/** The tab an arrow key moves to: left and right wrap around, Home and End jump to the ends. */
export function tabAfterKey(key: string, index: number, count: number): number | null {
  if (count < 1) return null;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** Where a sideways scroller has more to show. Two pixels of slack, because phones report fractions. */
export function scrollEdges(box: { scrollLeft: number; clientWidth: number; scrollWidth: number }): { left: boolean; right: boolean } {
  return { left: box.scrollLeft > 2, right: box.scrollLeft + box.clientWidth < box.scrollWidth - 2 };
}

/** Tag filters that cannot change the list: every meal on offer already has the tag. A filter that is on is never hidden. */
export function mootTags(meals: readonly Pick<Meal, "tags">[], tags: readonly MealTag[], active: readonly MealTag[]): MealTag[] {
  if (!meals.length) return [];
  return tags.filter((tag) => !active.includes(tag) && meals.every((meal) => meal.tags.includes(tag)));
}

/** A day of the plan as its pill shows it and as a screen reader says it. Noon, so no time zone moves the day. */
export function dayPillText(dayNumber: number, date: string): { weekday: string; spoken: string } {
  const at = new Date(`${date}T12:00:00`);
  if (Number.isNaN(at.getTime())) return { weekday: "", spoken: `Day ${dayNumber}` };
  return {
    weekday: at.toLocaleDateString("en-US", { weekday: "short" }),
    spoken: `Day ${dayNumber}, ${at.toLocaleDateString("en-US", { weekday: "long" })}`,
  };
}

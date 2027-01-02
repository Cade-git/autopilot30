import { isCustomRecipeId } from "./logic/customRecipes";
import type { Meal } from "./types";

/**
 * How long a meal really takes. `prepMinutes` of a slow-cooker or braised dish is only the work at the counter, so the
 * hours are read from its steps.
 */

const TIME = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?)\b/gi;
type Timed = Pick<Meal, "id" | "prepMinutes" | "steps">;

const OVERNIGHT = 8 * 60;
const isOvernight = (meal: Timed) => meal.steps.some((step) => /\bovernight\b/i.test(step));
const waits = (meal: Timed) => meal.steps.flatMap((step) => [...step.matchAll(TIME)]).reduce((sum, [, from, to, unit]) => sum + Number(to ?? from) * (/^h/i.test(unit) ? 60 : 1), 0);

const KNOWN = new WeakMap<Timed, number>();
/** Minutes from starting to eating. */
export function totalMinutes(meal: Timed): number {
  const known = KNOWN.get(meal) ?? countMinutes(meal);
  KNOWN.set(meal, known);
  return known;
}

function countMinutes(meal: Timed): number {
  // The time of their own recipes is what they typed, or what the page said.
  if (isCustomRecipeId(meal.id)) return meal.prepMinutes;
  return Math.max(meal.prepMinutes, waits(meal), isOvernight(meal) ? OVERNIGHT : 0);
}

const spell = (minutes: number) => {
  const [hours, rest] = [Math.floor(minutes / 60), Math.round((minutes % 60) / 5) * 5];
  if (!hours) return `${minutes} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
};
const isHandsOff = (meal: Timed) => totalMinutes(meal) >= meal.prepMinutes + 60;

/** For a tight row: "25 min", "8 hr slow cooker". */
export function shortTime(meal: Timed): string {
  if (!isHandsOff(meal)) return spell(totalMinutes(meal));
  if (isOvernight(meal)) return "overnight";
  return meal.steps.some((step) => /slow cooker/i.test(step)) ? `${spell(totalMinutes(meal))} slow cooker` : spell(totalMinutes(meal));
}

/** For the meal itself: "25 min to make", "20 min hands-on, 8 hr slow cooker". */
export function timeToMake(meal: Timed): string {
  if (!isHandsOff(meal)) return `${spell(totalMinutes(meal))} to make`;
  if (isOvernight(meal)) return `${spell(meal.prepMinutes)}, then overnight`;
  const short = shortTime(meal);
  return `${spell(meal.prepMinutes)} hands-on, ${short.endsWith("slow cooker") ? short : `${short} in all`}`;
}

/** This much longer than the planned meal is a different kind of evening. */
export const MUCH_SLOWER = 15;
export const isMuchSlower = (meal: Timed, than: Timed) => totalMinutes(meal) > totalMinutes(than) + MUCH_SLOWER;

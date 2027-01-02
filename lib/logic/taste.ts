import { MEALS } from "../data/library";
import { proteinOf } from "../mealPool";
import type { AppState, Meal, PlannedMeal } from "../types";
import { isCustomRecipeId } from "./customRecipes";

/** Thumbs up and down, by meal id, oldest first. */
export interface Taste {
  up: string[];
  down: string[];
}

/** Everything the planner may learn from. `away`: meals they swapped for another one, which says a little. */
export interface TastePrefs {
  taste?: Taste;
  away?: readonly string[];
}

/** One saved value has to stay small, see food_state. The oldest answers make way. */
export const MAX_VOTES = 80;

const isIds = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_VOTES && v.every((id) => typeof id === "string" && /^[\w-]{1,12}$/.test(id)) && new Set(v).size === v.length;
export const isTaste = (v: unknown): v is Taste => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const { up, down, ...rest } = v as Record<string, unknown>;
  return isIds(up) && isIds(down) && !Object.keys(rest).length && !up.some((id) => down.includes(id));
};

export type Vote = 1 | -1 | 0;
export const voteOf = (taste: Taste | undefined, mealId: string): Vote => (taste?.up.includes(mealId) ? 1 : taste?.down.includes(mealId) ? -1 : 0);

/** The same thumb again takes the answer back. */
export function vote(taste: Taste | undefined, mealId: string, value: Vote): Taste {
  const without = (ids: string[] = []) => ids.filter((id) => id !== mealId);
  return {
    up: [...without(taste?.up), ...(value === 1 ? [mealId] : [])].slice(-MAX_VOTES),
    down: [...without(taste?.down), ...(value === -1 ? [mealId] : [])].slice(-MAX_VOTES),
  };
}

/** Planned meals they swapped for something else and didn't come back to. */
export function swappedAway(plan: AppState["plan"]): string[] {
  const left = (m: PlannedMeal) => m.swapCount > 0 && m.originalMealId !== m.mealId && !isCustomRecipeId(m.originalMealId);
  return [...new Set(plan.flatMap((day) => day.meals.filter(left).map((m) => m.originalMealId)))];
}

/** What makes two meals alike: the protein, the kind of dish and what is in it. */
const traits = (meal: Meal) => [...new Set([`p:${proteinOf(meal)}`, `k:${meal.emoji ?? ""}`, ...meal.ingredients.map((i) => `i:${i.name.toLowerCase()}`)])];

let counted: { meals: readonly Meal[]; size: number; uses: Map<string, number> } | null = null;
/** Something half of all meals have says little. Something three meals have says a lot. */
function weightOf(trait: string): number {
  if (counted?.meals !== MEALS || counted.size !== MEALS.length) {
    const uses = new Map<string, number>();
    for (const meal of MEALS) for (const t of traits(meal)) uses.set(t, (uses.get(t) ?? 0) + 1);
    counted = { meals: MEALS, size: MEALS.length, uses };
  }
  return 1 / Math.sqrt(counted.uses.get(trait) ?? 1);
}

const LIKED = 6;
/** More than every other reason to choose a meal together, so it only comes back when there is nearly nothing else. */
const DISLIKED = 30;
const SWAPPED = 2.5;
const SIMILAR = 6;

/** Points for the planner: liked meals, meals like them, and the opposite. */
export function tasteScorer({ taste, away = [] }: TastePrefs): (meal: Meal) => number {
  if (!taste?.up.length && !taste?.down.length && !away.length) return () => 0;
  const lean = new Map<string, number>();
  const heard = new Map<string, number>();
  for (const meal of MEALS) {
    const v = voteOf(taste, meal.id);
    if (v) for (const t of traits(meal)) {
      lean.set(t, (lean.get(t) ?? 0) + v);
      heard.set(t, (heard.get(t) ?? 0) + 1);
    }
  }
  const left = new Set(away);
  const known = new Map<string, number>();
  return (meal) => {
    let points = known.get(meal.id);
    if (points === undefined) {
      const v = voteOf(taste, meal.id);
      let sum = 0;
      let all = 0;
      for (const t of traits(meal)) {
        const weight = weightOf(t);
        all += weight;
        // One answer counts for a third, and several that agree for nearly all.
        sum += (weight * (lean.get(t) ?? 0)) / ((heard.get(t) ?? 0) + 2);
      }
      points = (v === 1 ? LIKED : v === -1 ? -DISLIKED : (SIMILAR * sum) / all) - (v !== 1 && left.has(meal.id) ? SWAPPED : 0);
      known.set(meal.id, points);
    }
    return points;
  };
}

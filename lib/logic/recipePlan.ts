import { isCustomRecipeId, MAX_CUSTOM_RECIPES, RECIPE_SLOTS, recommendPortionMultiplier, type CustomRecipe } from "./customRecipes";
import { recipeWarnings } from "./recipeFit";
import type { DailyPlan, DietPreference, MealSlot, Targets } from "../types";

/** How much of the plan comes from a person's own recipes. */
export const RECIPE_PLAN_MODES = ["off", "mix", "only"] as const;
export type RecipePlanMode = (typeof RECIPE_PLAN_MODES)[number];
export const isRecipePlanMode = (v: unknown): v is RecipePlanMode => RECIPE_PLAN_MODES.includes(v as RecipePlanMode);

/** With this many recipes and no choice made, plans start to mix them in. */
export const MIX_FROM = 5;
const MAX_A_WEEK = 2;
/** Of the seven days, how many a mixed week takes from the person's recipes. */
export const MIX_DAYS = 4;
/** Four recipes at two times each cover the seven days of one meal. */
export const RECIPES_FOR_A_FULL_WEEK = Math.ceil(7 / MAX_A_WEEK);

export const recipePlanMode = (chosen: RecipePlanMode | null | undefined, recipeCount: number): RecipePlanMode =>
  chosen ?? (recipeCount >= MIX_FROM ? "mix" : "off");

/** Recipes the planner may use: nothing the person avoids, and nothing outside their diet. */
export const recipesForPlan = (recipes: readonly CustomRecipe[] | undefined, diet: DietPreference, dislikes: readonly string[] | undefined): CustomRecipe[] =>
  (recipes ?? []).filter((recipe) => !recipeWarnings(recipe, dislikes, diet).length);

/** Sizes each recipe for its meal's share of today's calories and protein. */
export const fitRecipes = (recipes: readonly CustomRecipe[] | undefined, targets: Pick<Targets, "calorieTarget" | "proteinFloorG">): CustomRecipe[] =>
  (recipes ?? []).map((recipe) => ({ ...recipe, portionMultiplier: recommendPortionMultiplier(recipe, targets.calorieTarget, targets.proteinFloorG) }));

export interface RecipePlan {
  mode: RecipePlanMode;
  /** The first day that may change. Earlier ones are already lived. */
  from?: number;
  /** Recipes already eaten in the week of `from`, once for each time. */
  used?: readonly string[];
  /** Meals already eaten on the day of `from`. */
  done?: readonly MealSlot[];
  /** Goes up with each tap on "Rebuild week", so a new week is not the same week again. */
  turn?: number;
}

const whole = (v: unknown, max: number, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : fallback);

/** Reads what the app sends with a plan request. */
export function readRecipePlan(v: unknown): RecipePlan {
  const src = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  return {
    mode: isRecipePlanMode(src.mode) ? src.mode : "off",
    from: whole(src.from, 400, 1),
    used: Array.isArray(src.used) ? src.used.filter(isCustomRecipeId).slice(0, 7 * 4) : [],
    done: (Array.isArray(src.done) ? src.done : []).filter((slot): slot is MealSlot => RECIPE_SLOTS.includes(slot as MealSlot)).slice(0, 4),
    turn: whole(src.turn, 10_000, 0),
  };
}

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

/** What a rebuild has to leave alone: the days before today and what was eaten today, or all of today with `keepToday`. */
export function livedRecipes(plan: readonly DailyPlan[], today: string, keepToday = false): Pick<RecipePlan, "from" | "used" | "done"> {
  const from = plan.find((day) => (keepToday ? day.date > today : day.date >= today))?.dayNumber ?? (plan.length ? plan.length + 1 : 1);
  const used = plan
    .filter((day) => day.dayNumber <= from && weekOf(day.dayNumber) === weekOf(from))
    .flatMap((day) => day.meals.filter((m) => day.dayNumber < from || m.eaten).map((m) => m.mealId))
    .filter(isCustomRecipeId);
  const done = (plan.find((day) => day.dayNumber === from)?.meals ?? []).filter((m) => m.eaten).map((m) => m.slot);
  return { from, used, done };
}

const turned = <T>(list: readonly T[], by: number): T[] => {
  const at = list.length ? by % list.length : 0;
  return [...list.slice(at), ...list.slice(0, at)];
};

/**
 * Puts the person's recipes on a finished plan. Each recipe goes to its own meal, at most twice a week, spread out, with
 * pinned ones first in every week. Meals there are not enough recipes for keep their EasyLean meal.
 */
export function placeRecipes(plan: DailyPlan[], recipes: readonly CustomRecipe[], { mode, from = 1, used = [], done = [], turn = 0 }: RecipePlan): DailyPlan[] {
  if (mode === "off" || !recipes.length || !plan.length) return plan;
  const next = plan.map((day) => ({ ...day, meals: [...day.meals] }));
  const cap = mode === "only" ? MAX_A_WEEK : 1;
  for (const [s, { slot }] of plan[0].meals.entries()) {
    const own = [...recipes].filter((r) => r.slot === slot).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    if (!own.length) continue;
    const pinned = own.filter((r) => r.pinned);
    const others = own.filter((r) => !r.pinned);
    let offset = turn;
    for (let week = 0; week <= weekOf(plan.length); week++) {
      const days = next.filter((d) => weekOf(d.dayNumber) === week && d.dayNumber >= from && !(d.dayNumber === from && done.includes(slot)));
      const times = new Map<string, number>();
      const before = week === weekOf(from) ? used.filter((id) => own.some((r) => r.id === id)) : [];
      for (const id of before) times.set(id, (times.get(id) ?? 0) + 1);

      const queue = [...turned(pinned, week * 7), ...turned(others, offset)];
      const waiting = pinned.filter((r) => !times.has(r.id)).length;
      const want = mode === "only" ? days.length : Math.min(days.length, Math.max(waiting, Math.ceil((MIX_DAYS * (days.length + before.length)) / 7) - before.length));
      const picks: CustomRecipe[] = [];
      for (let pass = 1; pass <= cap; pass++) {
        for (const recipe of queue) {
          if (picks.length >= want || (times.get(recipe.id) ?? 0) >= pass) continue;
          times.set(recipe.id, (times.get(recipe.id) ?? 0) + 1);
          picks.push(recipe);
        }
      }
      offset += Math.max(1, picks.filter((r) => !r.pinned).length);
      if (!picks.length) continue;

      const spots = picks.map((_, i) => days[Math.floor((i * days.length) / picks.length)]);
      const clashes = (order: CustomRecipe[]) => order.some((recipe, i) => next[spots[i].dayNumber - 2]?.meals[s]?.mealId === recipe.id || (i > 0 && spots[i - 1].dayNumber === spots[i].dayNumber - 1 && order[i - 1].id === recipe.id));
      const orders = picks.map((_, i) => turned(picks, week + turn + i));
      const order = orders.find((o) => !clashes(o)) ?? orders[0];
      order.forEach((recipe, i) => {
        spots[i].meals[s] = { ...spots[i].meals[s], mealId: recipe.id, originalMealId: recipe.id };
      });
    }
  }
  return next;
}

const PLURAL: Record<MealSlot, string> = { breakfast: "breakfasts", lunch: "lunches", dinner: "dinners", snack: "snacks" };

/** "Add 3 more dinners to plan fully from your recipes." Null when there are enough, or no room to add more. */
export function recipeGapText(usable: readonly CustomRecipe[], slots: readonly MealSlot[], saved = usable.length): string | null {
  if (saved >= MAX_CUSTOM_RECIPES) return null;
  const parts = (["dinner", "lunch", "breakfast", "snack"] as const)
    .filter((slot) => slots.includes(slot))
    .map((slot) => ({ slot, missing: RECIPES_FOR_A_FULL_WEEK - usable.filter((r) => r.slot === slot).length }))
    .filter(({ missing }) => missing > 0)
    .map(({ slot, missing }, i) => `${missing}${i ? "" : " more"} ${missing === 1 ? slot : PLURAL[slot]}`);
  if (!parts.length) return null;
  const list = parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
  return `Add ${list} to plan fully from your recipes.`;
}

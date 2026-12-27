import type { Meal, MealSlot } from "./types";
import { hasAllergies, isSafeMeal, type AllergyList } from "./logic/allergens";
import { mealAllowedByPrefs } from "./logic/foodPrefs";
import type { PlanFit } from "./logic/personal";

/** Fewer than this many meals for a slot gets repetitive, so cooking time and budget give way first. */
export const MIN_SLOT_CHOICES = 4;
const COST: Record<PlanFit["budget"], readonly [number, number, number]> = {
  tight: [1.6, 1, 0.4],
  normal: [1, 1, 1],
  flexible: [0.9, 1, 1.4],
};
/** With half an hour to spare, lean toward the meals that are actually cooked. */
const COOKED_MINUTES = 8;

const fits = (m: Meal, slot: MealSlot) => m.slot === slot || !!m.alsoFits?.includes(slot);

/** Cooking time and budget narrow a slot's meals but never empty it. Allergies are handled before this. */
export function narrowToFit(pool: Meal[], fit: PlanFit): Meal[] {
  let out = pool;
  const quick = out.filter((m) => m.prepMinutes <= fit.cookTime);
  if (quick.length >= MIN_SLOT_CHOICES) out = quick;
  else if (quick.length < out.length) {
    const next = [...out].sort((a, b) => a.prepMinutes - b.prepMinutes || a.id.localeCompare(b.id)).slice(0, MIN_SLOT_CHOICES);
    out = out.filter((m) => next.includes(m));
  }
  if (fit.budget === "tight") {
    const cheap = out.filter((m) => (m.costTier ?? 2) < 3);
    if (cheap.length >= MIN_SLOT_CHOICES) out = cheap;
  }
  return out;
}

/** How often a meal should come up for this person, around 1. Above 0 always. */
export function fitWeight(meal: Meal, fit: PlanFit): number {
  const cooked = fit.cookTime === 30 && meal.prepMinutes >= COOKED_MINUTES ? 1.4 : 1;
  return (fit.weights[meal.id] ?? 1) * COST[fit.budget][(meal.costTier ?? 2) - 1] * cooked;
}

/** Whether anything here changes how often meals come up. */
export const changesWeights = (fit: PlanFit) => fit.budget !== "normal" || fit.cookTime === 30 || Object.keys(fit.weights).length > 0;

/** Slots with too little to rotate once allergies (and dislikes) are taken out. */
export function thinSlots(meals: readonly Meal[], slots: readonly MealSlot[], allergy: AllergyList, foodDislikes: readonly string[] = []): { slot: MealSlot; left: number }[] {
  if (!hasAllergies(allergy)) return [];
  const safe = meals.filter((m) => isSafeMeal(m, allergy));
  return slots
    .map((slot) => {
      const all = safe.filter((m) => fits(m, slot));
      const liked = all.filter((m) => mealAllowedByPrefs(m, foodDislikes));
      return { slot, left: liked.length || all.length };
    })
    .filter(({ left }) => left < 3);
}

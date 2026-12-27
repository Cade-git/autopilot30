import { coreProteinLabel, mealProteinFamilies, pickWeekCoreProteins, type CoreProteinFamily } from "./coreProteins";
import { weekRange } from "./groceries";
import { getMeal } from "./plan";
import type { DailyPlan, DietPreference, Meal } from "./types";

const PREP_BY_FAMILY: Record<CoreProteinFamily, string> = {
  chicken: "Cook or shred the week's chicken once, then portion it into lunch and dinner boxes.",
  turkey: "Brown or reheat the turkey in one batch and freeze half if the week runs long.",
  beef: "Cook the lean beef once, cool it quickly, and split it across rice bowls.",
  shrimp: "Keep shrimp frozen and thaw only the night's portion so it stays fresh.",
  salmon: "Bake salmon portions on Sunday and refrigerate them for the first half of the week.",
  tuna: "Keep tuna pouches in the pantry and mix salad bowls the night before.",
  cod: "Pat cod dry, season it, and cook it the day you eat it for the best texture.",
  eggs: "Hard-boil a half-dozen eggs on Sunday for breakfasts and snacks.",
  dairy: "Portion Greek yogurt or cottage cheese into jars so breakfast is grab-and-go.",
  plant: "Rinse beans or press tofu on Sunday and keep them ready for bowls.",
  powder: "Pre-pack protein powder scoops so shakes take under a minute.",
};

export function weekMeals(plan: DailyPlan[], weekIndex: number): Meal[] {
  const { from, to } = weekRange(weekIndex);
  const ids = new Set(
    plan.filter((day) => day.dayNumber >= from && day.dayNumber <= to).flatMap((day) => day.meals.map((meal) => meal.mealId)),
  );
  return [...ids].map((id) => getMeal(id));
}

export function weekCoreProteinsFromPlan(
  plan: DailyPlan[],
  weekIndex: number,
  diet: DietPreference,
  likes: readonly string[] = [],
  dislikes: readonly string[] = [],
): CoreProteinFamily[] {
  const meals = weekMeals(plan, weekIndex);
  const present = pickWeekCoreProteins(meals, diet, weekIndex, likes, dislikes);
  const used = new Set(meals.flatMap((meal) => mealProteinFamilies(meal)));
  const matched = present.filter((family) => used.has(family));
  return (matched.length ? matched : present).slice(0, 4);
}

/** 3–4 short Sunday batch-prep bullets from that week's core proteins. */
export function sundayPrepTips(
  plan: DailyPlan[],
  weekIndex: number,
  diet: DietPreference,
  likes: readonly string[] = [],
  dislikes: readonly string[] = [],
): string[] {
  const cores = weekCoreProteinsFromPlan(plan, weekIndex, diet, likes, dislikes);
  const tips = cores.map((family) => PREP_BY_FAMILY[family]);
  if (tips.length < 3) {
    tips.push("Wash produce and portion snacks so weekday meals stay one-step.");
  }
  if (tips.length < 3) {
    tips.push(`This week's proteins: ${cores.map(coreProteinLabel).join(", ") || "your planned meals"}.`);
  }
  return tips.slice(0, 4);
}

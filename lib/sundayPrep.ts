import { coreProteinLabel, mealProteinFamilies, type CoreProteinFamily } from "./coreProteins";
import { weekRange } from "./groceries";
import { getMeal } from "./plan";
import type { DailyPlan, Meal } from "./types";

/** Cooked ahead only for the first days of the week. What comes later is cooked on its own day. */
const FIRST_DAYS = 3;

const PREP_BY_FAMILY: Record<CoreProteinFamily, string | ((meals: string) => string)> = {
  chicken: (meals) => `Cook the chicken for ${meals} ahead. Cook the rest of the week's chicken on its day.`,
  turkey: (meals) => `Cook the turkey for ${meals} ahead, and freeze what you need later in the week.`,
  beef: (meals) => `Cook the beef for ${meals} ahead. Freeze the beef for the end of the week.`,
  shrimp: "Keep shrimp frozen and thaw only the night's portion so it stays fresh.",
  salmon: "Freeze the salmon for later in the week and thaw it in the fridge the day before.",
  tuna: "Keep the canned tuna in the pantry and mix it the day you eat it.",
  cod: "Pat cod dry, season it, and cook it the day you eat it for the best texture.",
  eggs: "Hard-boil a half-dozen eggs on Sunday for breakfasts and snacks.",
  dairy: "Portion Greek yogurt or cottage cheese into jars so breakfast is grab-and-go.",
  plant: "Rinse the canned beans and keep them ready for bowls.",
  powder: "Pre-pack protein powder scoops so shakes take under a minute.",
};

export function weekMeals(plan: DailyPlan[], weekIndex: number): Meal[] {
  const { from, to } = weekRange(weekIndex);
  const ids = new Set(
    plan.filter((day) => day.dayNumber >= from && day.dayNumber <= to).flatMap((day) => day.meals.map((meal) => meal.mealId)),
  );
  return [...ids].map((id) => getMeal(id));
}

/** The proteins this week's meals really use, the most used first. */
export function weekCoreProteinsFromPlan(plan: DailyPlan[], weekIndex: number): CoreProteinFamily[] {
  const uses = new Map<CoreProteinFamily, number>();
  for (const meal of weekMeals(plan, weekIndex)) for (const family of mealProteinFamilies(meal)) uses.set(family, (uses.get(family) ?? 0) + 1);
  return [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([family]) => family);
}

/** 3–4 short Sunday batch-prep bullets from that week's core proteins. */
export function sundayPrepTips(plan: DailyPlan[], weekIndex: number): string[] {
  const cores = weekCoreProteinsFromPlan(plan, weekIndex);
  const { from } = weekRange(weekIndex);
  const soon = plan.filter((day) => day.dayNumber >= from && day.dayNumber < from + FIRST_DAYS).flatMap((day) => day.meals.filter((m) => !m.fastFoodOrderId && m.batchRole !== "leftover").map((m) => getMeal(m.mealId)));
  const tips = cores.flatMap((family) => {
    const tip = PREP_BY_FAMILY[family];
    if (typeof tip === "string") return [tip];
    const names = [...new Set(soon.filter((meal) => mealProteinFamilies(meal).includes(family)).map((meal) => meal.name))].slice(0, 2);
    return names.length ? [tip(names.join(" and "))] : [];
  });
  if (tips.length < 3) {
    tips.push("Wash produce and portion snacks so weekday meals stay one-step.");
  }
  if (tips.length < 3) {
    tips.push(`This week's proteins: ${cores.map(coreProteinLabel).join(", ") || "your planned meals"}.`);
  }
  return tips.slice(0, 4);
}

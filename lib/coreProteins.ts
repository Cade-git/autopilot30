import { mealAllowedByPrefs, mealLikeScore } from "./logic/foodPrefs";
import type { DietPreference, Meal, MealSlot } from "./types";

/** Shopping proteins a week can cluster around. Eggs, dairy, and plants stay available as supports. */
export const CORE_PROTEIN_FAMILIES = [
  "chicken",
  "turkey",
  "beef",
  "shrimp",
  "salmon",
  "tuna",
  "cod",
  "eggs",
  "dairy",
  "plant",
  "powder",
] as const;

export type CoreProteinFamily = (typeof CORE_PROTEIN_FAMILIES)[number];

const MEAT_FAMILIES: ReadonlySet<CoreProteinFamily> = new Set(["chicken", "turkey", "beef", "shrimp", "salmon", "tuna", "cod"]);
const SEAFOOD_FAMILIES: ReadonlySet<CoreProteinFamily> = new Set(["shrimp", "salmon", "tuna", "cod"]);

const FAMILY_PATTERNS: { family: CoreProteinFamily; pattern: RegExp }[] = [
  { family: "chicken", pattern: /\bchicken\b/i },
  { family: "turkey", pattern: /\bturkey\b/i },
  { family: "beef", pattern: /\bbeef\b/i },
  { family: "shrimp", pattern: /\bshrimp\b/i },
  { family: "salmon", pattern: /\bsalmon\b/i },
  { family: "tuna", pattern: /\btuna\b/i },
  { family: "cod", pattern: /\bcod\b/i },
  { family: "eggs", pattern: /\begg/i },
  { family: "dairy", pattern: /\b(yogurt|cottage cheese|milk|whey)\b/i },
  { family: "plant", pattern: /\b(tofu|edamame|chickpea|black bean|lentil|bean)\b/i },
  { family: "powder", pattern: /\bprotein powder\b/i },
];

const FAMILY_LABEL: Record<CoreProteinFamily, string> = {
  chicken: "chicken",
  turkey: "turkey",
  beef: "lean beef",
  shrimp: "shrimp",
  salmon: "salmon",
  tuna: "tuna",
  cod: "cod",
  eggs: "eggs",
  dairy: "Greek yogurt and cottage cheese",
  plant: "beans and tofu",
  powder: "protein powder",
};

function mealProteinText(meal: Meal): string {
  return [meal.name, ...meal.ingredients.map((ingredient) => ingredient.name)].join(" ");
}

/** Protein families this meal actually shops for. Cheese-only sides do not count as dairy. */
export function mealProteinFamilies(meal: Meal): CoreProteinFamily[] {
  const text = mealProteinText(meal);
  return FAMILY_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ family }) => family);
}

export function mealMeatFamilies(meal: Meal): CoreProteinFamily[] {
  return mealProteinFamilies(meal).filter((family) => MEAT_FAMILIES.has(family));
}

/** Meat families must be in the week's cores. Eggs, dairy, plants, and powder stay usable as supports. */
export function mealFitsWeekCores(meal: Meal, cores: readonly CoreProteinFamily[]): boolean {
  if (!cores.length) return true;
  const allowed = new Set(cores);
  return mealMeatFamilies(meal).every((family) => allowed.has(family));
}

function familyLikeScore(family: CoreProteinFamily, likes: readonly string[]): number {
  const needle = FAMILY_LABEL[family];
  return likes.reduce((score, like) => {
    const term = like.trim().toLowerCase();
    if (!term) return score;
    if (needle.includes(term) || term.includes(family) || (family === "dairy" && /yogurt|cottage/.test(term))) return score + 1;
    if (SEAFOOD_FAMILIES.has(family) && /seafood|fish/.test(term)) return score + 1;
    return score;
  }, 0);
}

function familyBlocked(family: CoreProteinFamily, diet: DietPreference, dislikes: readonly string[]): boolean {
  if (diet === "vegetarian" && MEAT_FAMILIES.has(family)) return true;
  const text = `${family} ${FAMILY_LABEL[family]}`;
  return dislikes.some((dislike) => {
    const term = dislike.trim().toLowerCase();
    if (!term) return false;
    if (term === "fish_seafood" && SEAFOOD_FAMILIES.has(family)) return true;
    if (term === "chicken" && family === "chicken") return true;
    if (term === "beef" && family === "beef") return true;
    if (term === "eggs" && family === "eggs") return true;
    if (term === "dairy" && family === "dairy") return true;
    if (term === "tofu_soy" && family === "plant") return true;
    return text.includes(term) || term.includes(family);
  });
}

function coversSlot(meals: Meal[], cores: readonly CoreProteinFamily[], slot: MealSlot): boolean {
  return meals.some((meal) => (meal.slot === slot || meal.alsoFits?.includes(slot)) && mealFitsWeekCores(meal, cores));
}

/**
 * Pick 3–4 shopping proteins for one week. Meat families rotate so the month stays varied,
 * while likes pull a preferred protein forward and dislikes / diet keep blocked families out.
 */
export function pickWeekCoreProteins(
  meals: readonly Meal[],
  diet: DietPreference,
  weekIndex: number,
  likes: readonly string[] = [],
  dislikes: readonly string[] = [],
  slots: readonly MealSlot[] = ["breakfast", "lunch", "dinner", "snack"],
): CoreProteinFamily[] {
  const allowedMeals = meals.filter((meal) => mealAllowedByPrefs(meal, dislikes));
  const present = CORE_PROTEIN_FAMILIES.filter((family) =>
    allowedMeals.some((meal) => mealProteinFamilies(meal).includes(family)) && !familyBlocked(family, diet, dislikes),
  );
  const meats = present.filter((family) => MEAT_FAMILIES.has(family));
  const supports = present.filter((family) => !MEAT_FAMILIES.has(family));

  const rank = (family: CoreProteinFamily) =>
    familyLikeScore(family, likes) * 10 +
    allowedMeals.filter((meal) => mealProteinFamilies(meal).includes(family)).reduce((sum, meal) => sum + mealLikeScore(meal, likes), 0);

  const rankedMeats = [...meats].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
  const rankedSupports = [...supports].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));

  const rotatedMeats = rankedMeats.length
    ? [...rankedMeats.slice(weekIndex % rankedMeats.length), ...rankedMeats.slice(0, weekIndex % rankedMeats.length)]
    : [];

  const cores: CoreProteinFamily[] = [];
  const seafoodUsed = { value: false };
  for (const family of rotatedMeats) {
    if (cores.length >= 3) break;
    if (SEAFOOD_FAMILIES.has(family) && seafoodUsed.value) continue;
    cores.push(family);
    if (SEAFOOD_FAMILIES.has(family)) seafoodUsed.value = true;
  }
  for (const family of rankedSupports) {
    if (cores.length >= 4) break;
    cores.push(family);
  }
  while (cores.length < 3) {
    const next = [...rotatedMeats, ...rankedSupports].find((family) => !cores.includes(family));
    if (!next) break;
    cores.push(next);
  }

  const needed = slots.filter((slot) => slot !== "snack");
  if (needed.every((slot) => coversSlot(allowedMeals, cores, slot))) return cores.slice(0, 4);

  for (const family of [...rotatedMeats, ...rankedSupports]) {
    if (cores.includes(family)) continue;
    const next = [...cores, family];
    if (needed.every((slot) => coversSlot(allowedMeals, next, slot))) return next.slice(0, 4);
  }
  return cores.slice(0, 4);
}

export function weekIndexForDay(dayNumber: number): number {
  return Math.floor((dayNumber - 1) / 7);
}

export function coreProteinLabel(family: CoreProteinFamily): string {
  return FAMILY_LABEL[family];
}

/** Distinct meat & deli grocery names for a set of meals. */
export function distinctMeatNames(meals: readonly Meal[]): string[] {
  const names = new Set<string>();
  for (const meal of meals) {
    for (const ingredient of meal.ingredients) {
      if (ingredient.aisle === "meat_deli") names.add(ingredient.name);
    }
  }
  return [...names].sort();
}

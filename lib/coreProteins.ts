import type { Meal } from "./types";

/** Shopping proteins a week can cluster around. Eggs, dairy, and plants stay available as supports. */
const CORE_PROTEIN_FAMILIES = [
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

const FAMILY_PATTERNS: { family: CoreProteinFamily; pattern: RegExp }[] = [
  { family: "chicken", pattern: /\bchicken\b(?! (?:broth|stock))/i },
  { family: "turkey", pattern: /\bturkey\b/i },
  { family: "beef", pattern: /\bbeef\b(?! (?:broth|stock))/i },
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
  plant: "beans and lentils",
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

export function coreProteinLabel(family: CoreProteinFamily): string {
  return FAMILY_LABEL[family];
}

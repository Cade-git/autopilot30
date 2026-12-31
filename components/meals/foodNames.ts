/**
 * A food's name or brand as it is shown. A source that shouts ("GREEK YOGURT", "TRADER JOE'S") is written as a title.
 * Anything with a small letter in it is left as its maker wrote it. For display only: what is logged keeps the source's own text.
 */
export function shownFoodName(text: string): string {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}[^\p{Lu}]*\p{Lu}/u.test(text)) return text;
  return text.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** What a serving holds, in words: "120 kcal", "23 g protein", "9 g carbs", "1 g fat". Each part stays whole when the line wraps. */
export function servingFacts(food: { calories: number; proteinG: number; carbs: number; fat: number }, multiplier = 1): string[] {
  const of = (value: number) => Math.round(value * multiplier);
  return [`${of(food.calories)} kcal`, `${of(food.proteinG)} g protein`, `${of(food.carbs)} g carbs`, `${of(food.fat)} g fat`];
}

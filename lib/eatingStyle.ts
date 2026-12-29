import type { DietPreference, Meal, MealProtein, MealSlot } from "./types";

/** The four answers to "How do you like to eat?". They fit one phone screen. */
export const EATING_STYLES: { id: DietPreference; label: string; emoji: string; hint: string }[] = [
  { id: "everything", label: "Eat everything", emoji: "🍽️", hint: "Beef, chicken and seafood" },
  { id: "beef_lover", label: "Beef lover", emoji: "🥩", hint: "Mostly beef" },
  { id: "chicken_lover", label: "Chicken lover", emoji: "🍗", hint: "Mostly chicken" },
  { id: "vegetarian", label: "Vegetarian", emoji: "🥦", hint: "No meat or seafood" },
];

export const EATING_STYLE_IDS = EATING_STYLES.map((style) => style.id);
export const isEatingStyle = (v: unknown): v is DietPreference => EATING_STYLE_IDS.includes(v as DietPreference);
export const styleLabel = (id: DietPreference) => EATING_STYLES.find((style) => style.id === id)?.label ?? "Eat everything";

/** How a month of lunches and dinners is shared out. */
export const PROTEIN_MIX: Record<DietPreference, Partial<Record<MealProtein, number>>> = {
  everything: { beef: 0.4, chicken: 0.4, seafood: 0.2 },
  beef_lover: { beef: 0.6, chicken: 0.2, seafood: 0.2 },
  chicken_lover: { chicken: 0.6, beef: 0.2, seafood: 0.2 },
  vegetarian: { vegetarian: 1 },
};

/** What we saved before there were eating styles. Old apps still send these, and the `profiles` table still holds them. */
export const OLD_DIETS = ["standard", "no_pork", "vegetarian", "microwave_only"] as const;
export type OldDiet = (typeof OLD_DIETS)[number];
export const isOldDiet = (v: unknown): v is OldDiet => OLD_DIETS.includes(v as OldDiet);

/** What a saved diet means today. no_pork becomes a dislike and microwave_only becomes "Quick meals only". */
export function fromSavedDiet(saved: unknown): { style: DietPreference; dislikesPork: boolean; quickMeals: boolean } {
  return {
    style: isEatingStyle(saved) ? saved : "everything",
    dislikesPork: saved === "no_pork",
    quickMeals: saved === "microwave_only",
  };
}

/** What goes in the `profiles` table, in words every version of the app understands. The style itself is saved beside it. */
export const toSavedDiet = (style: DietPreference): OldDiet => (style === "vegetarian" ? "vegetarian" : "standard");

const MAIN: ReadonlySet<MealSlot> = new Set(["lunch", "dinner"]);
export const isMainSlot = (slot: MealSlot) => MAIN.has(slot);
export const isMeatless = (meal: Pick<Meal, "tags">) => meal.tags.includes("vegetarian");

/**
 * Whether a library meal suits a style in this slot. Vegetarians only ever get vegetarian meals. Everybody else gets
 * meat or seafood at lunch and dinner, while a meatless breakfast or snack is fine for all.
 */
export function suitsStyle(meal: Pick<Meal, "tags">, style: DietPreference, slot?: MealSlot): boolean {
  if (style === "vegetarian") return isMeatless(meal);
  return !(slot && isMainSlot(slot) && isMeatless(meal));
}

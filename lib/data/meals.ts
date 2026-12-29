import { libraryMeal, MEALS } from "./library";
import { MEAL_PHOTO_IDS } from "./mealPhotoIds";

export { MEALS };

export type MealPhotoSize = "thumb" | "full";

/** A photo of ours for this meal, or null: then the card shows its emoji. */
export function mealPhotoSrc(mealId: string, size: MealPhotoSize = "thumb"): string | null {
  const meal = libraryMeal(mealId);
  if (meal?.photo) return meal.photo;
  const id = meal?.id ?? mealId;
  if (!MEAL_PHOTO_IDS.has(id)) return null;
  return size === "full" ? `/meals/${id}.webp` : `/meals/thumbs/${id}.webp`;
}

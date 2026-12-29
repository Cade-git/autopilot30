import { libraryMeal, MEALS } from "./library";

export { MEALS };

/** A photo of ours for this meal, or null: then the card shows its emoji. */
export const mealPhotoSrc = (mealId: string): string | null => libraryMeal(mealId)?.photo ?? null;

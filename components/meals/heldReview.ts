import { signal } from "@/lib/ui/tabSwipe";
import type { CustomRecipe, ParsedRecipeDraft, RecipeDraft, RecipeSource } from "@/lib/logic/customRecipes";
import { askForView } from "./mealsView";
import type { UnsavedReview } from "./RecipeImportReview";

/** Everything needed to open a closed review again just as it was left. */
export interface HeldReview {
  draft: ParsedRecipeDraft | RecipeDraft | CustomRecipe;
  source: RecipeSource;
  note: string;
  kept: UnsavedReview;
}

/** A review on its way back to My Recipes, which takes it as soon as it is on screen. */
export const heldReview = signal<HeldReview>();

/** "Keep editing" stays on screen longer than the page that offered it, so it opens the review in My Recipes from wherever it is tapped. */
export function keepEditing(review: HeldReview, router: { push: (href: string) => void }) {
  askForView("recipes");
  heldReview.set(review);
  if (window.location.pathname !== "/meals") router.push("/meals");
}

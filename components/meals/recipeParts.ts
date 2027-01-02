import { onDemand } from "@/lib/ui/onDemand";

// What only a tap in My Recipes opens, fetched once Meals is quiet.
const panel = onDemand(() => import("./RecipeImport").then((mod) => mod.RecipeImportPanel));
const review = onDemand(() => import("./RecipeImportReview").then((mod) => mod.RecipeReview));

export const { OnDemand: RecipeImportPanel, useHere: useImportPanel } = panel;
export const RecipeReview = review.OnDemand;
export const warmRecipeParts = () => {
  panel.warm();
  review.warm();
};

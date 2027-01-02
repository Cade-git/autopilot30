import { Pill } from "@/components/ui/Pill";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";

/** Marks a planned meal that is the person's own. */
export function YourRecipeBadge({ mealId }: { mealId: string }) {
  return isCustomRecipeId(mealId) ? <Pill tone="brand">Your recipe</Pill> : null;
}

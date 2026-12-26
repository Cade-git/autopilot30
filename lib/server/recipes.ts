import { normalizeCustomRecipes, normalizeDraft, type CustomRecipe } from "@/lib/logic/customRecipes";

export function recipeFromRow(row: Record<string, unknown>): CustomRecipe | null {
  const draft = normalizeDraft({
    title: row.title,
    slot: row.slot,
    servings: row.servings,
    prepMinutes: row.prep_minutes,
    calories: row.calories,
    proteinG: row.protein_g,
    carbs: row.carbs,
    fat: row.fat,
    fiber: row.fiber,
    ingredients: row.ingredients,
    steps: row.steps,
  });
  const [recipe] = normalizeCustomRecipes([{
    id: row.id,
    ...draft,
    source: row.source,
    portionMultiplier: 1,
    createdAt: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : new Date().toISOString(),
  }]);
  return recipe ?? null;
}

export function recipeToRow(userId: string, recipe: CustomRecipe) {
  return {
    id: recipe.id,
    user_id: userId,
    title: recipe.title,
    slot: recipe.slot,
    servings: recipe.servings,
    prep_minutes: recipe.prepMinutes,
    calories: recipe.calories,
    protein_g: recipe.proteinG,
    carbs: recipe.carbs,
    fat: recipe.fat,
    fiber: recipe.fiber,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    source: recipe.source,
    updated_at: recipe.updatedAt,
    created_at: recipe.createdAt,
  };
}

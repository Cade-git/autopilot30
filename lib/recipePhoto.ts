/**
 * Browser mirror of the photo import switch. It only hides buttons: the server decides on every request
 * (lib/server/recipeAiConfig.ts). On unless the value is exactly "false".
 */
export function isRecipePhotoPublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RECIPE_PHOTO_ENABLED !== "false";
}

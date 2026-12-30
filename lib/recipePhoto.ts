/**
 * Browser mirrors of the recipe import switches. They only hide buttons: the server decides on every request
 * (lib/server/recipeAiConfig.ts). Photo is on unless the value is exactly "false". Video is off unless the
 * value is exactly "true", including when it is unset.
 */
export function isRecipePhotoPublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RECIPE_PHOTO_ENABLED !== "false";
}

export function isRecipeVideoPublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RECIPE_VIDEO_ENABLED === "true";
}

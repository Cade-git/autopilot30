/** Recipe photo reading. Off unless RECIPE_PHOTO_ENABLED is exactly "true". */
export function isRecipePhotoEnabled(): boolean {
  return process.env.RECIPE_PHOTO_ENABLED === "true";
}

/** Browser mirror of RECIPE_PHOTO_ENABLED. Off unless the public value is exactly "true". */
export function isRecipePhotoPublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_RECIPE_PHOTO_ENABLED === "true";
}

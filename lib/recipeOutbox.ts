import type { CustomRecipe } from "./logic/customRecipes";
import type { AppState } from "./types";

/** "retry": not on the account yet, try again later. "rejected": the account will never take it, so stop asking. */
export type Sent = "ok" | "retry" | "rejected";

const MAX = 200;
type Lists = Pick<AppState, "recipesUnsent" | "recipeDeletesUnsent">;

/** A recipe was added or changed here. It stays on the list until the account has it. */
export const recipeToSend = (s: Lists, id: string): Lists => ({
  recipesUnsent: [id, ...(s.recipesUnsent ?? []).filter((x) => x !== id)].slice(0, MAX),
  recipeDeletesUnsent: (s.recipeDeletesUnsent ?? []).filter((x) => x !== id),
});

/** A recipe was deleted here. The account is told until it has let go of it too. */
export const recipeToDelete = (s: Lists, id: string): Lists => ({
  recipesUnsent: (s.recipesUnsent ?? []).filter((x) => x !== id),
  recipeDeletesUnsent: [id, ...(s.recipeDeletesUnsent ?? []).filter((x) => x !== id)].slice(0, MAX),
});

export const hasUnsentRecipes = (s: Lists): boolean => !!(s.recipesUnsent?.length || s.recipeDeletesUnsent?.length);

export interface RecipeSender {
  save(recipe: CustomRecipe): Promise<Sent>;
  remove(id: string): Promise<Sent>;
}

/**
 * Sends what the account is still missing. Answers which ids are settled, so the caller can take exactly those
 * off its lists: one that changed again while it was on its way stays on.
 */
export async function sendUnsentRecipes(
  s: Lists & Pick<AppState, "customRecipes">,
  sender: RecipeSender,
): Promise<{ saved: { id: string; updatedAt: string | null }[]; removed: string[] }> {
  const saved: { id: string; updatedAt: string | null }[] = [];
  const removed: string[] = [];
  for (const id of s.recipeDeletesUnsent ?? []) {
    if ((await sender.remove(id)) !== "retry") removed.push(id);
  }
  for (const id of s.recipesUnsent ?? []) {
    const recipe = (s.customRecipes ?? []).find((r) => r.id === id);
    // Deleted since: there is nothing left to send.
    if (!recipe) saved.push({ id, updatedAt: null });
    else if ((await sender.save({ ...recipe, pinned: !!recipe.pinned })) !== "retry") saved.push({ id, updatedAt: recipe.updatedAt });
  }
  return { saved, removed };
}

/** Takes settled ids off the lists, unless the recipe changed again in the meantime. */
export function settleRecipes(
  s: Lists & Pick<AppState, "customRecipes">,
  done: { saved: { id: string; updatedAt: string | null }[]; removed: string[] },
): Lists {
  const current = new Map((s.customRecipes ?? []).map((r) => [r.id, r.updatedAt]));
  const sent = new Map(done.saved.map((d) => [d.id, d.updatedAt]));
  return {
    recipesUnsent: (s.recipesUnsent ?? []).filter((id) => !sent.has(id) || (current.has(id) && current.get(id) !== sent.get(id))),
    recipeDeletesUnsent: (s.recipeDeletesUnsent ?? []).filter((id) => !done.removed.includes(id)),
  };
}

import { fromEntries, type Entries } from "@/lib/sync";
import { setCustomMeals } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { smartReminder, type SmartReminder } from "@/lib/smartReminder";
import { loadLibrary } from "./library";
import { recipeFromRow } from "./recipes";
import { db } from "./supabase";

interface Kitchen { entries: Entries; recipes: Record<string, unknown>[] }

/** Works out somebody's reminder from their saved plan and kitchen. Null: nothing worth a notification. */
export async function smartReminderFor(userId: string, today: string): Promise<SmartReminder | null> {
  await loadLibrary();
  const kitchen = await db<Kitchen | null>("push_kitchen", { p_user: userId });
  if (!kitchen?.entries) return null;
  const customRecipes = kitchen.recipes.map(recipeFromRow).filter((recipe) => recipe !== null);
  // Nothing below waits, so one person's recipes are never there while another person's reminder is worked out.
  setCustomMeals(customRecipes);
  try {
    return smartReminder(fromEntries(kitchen.entries, { ...emptyState(), customRecipes }), today);
  } finally {
    setCustomMeals([]);
  }
}

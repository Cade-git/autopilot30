import { fromEntries, type Entries } from "@/lib/sync";
import { setCustomMeals } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import type { TonightKitchen } from "@/lib/logic/pushSchedule";
import { smartReminder, tonightKitchen, type SmartReminder } from "@/lib/smartReminder";
import type { AppState } from "@/lib/types";
import { loadLibrary } from "./library";
import { recipeFromRow } from "./recipes";
import { db } from "./supabase";

interface Kitchen { entries: Entries; recipes: Record<string, unknown>[] }

/** Works something out from somebody's saved plan and kitchen. Null when they have no food on record. */
async function withKitchen<T>(userId: string, work: (state: AppState) => T): Promise<T | null> {
  await loadLibrary();
  const kitchen = await db<Kitchen | null>("push_kitchen", { p_user: userId });
  if (!kitchen?.entries) return null;
  const customRecipes = kitchen.recipes.map(recipeFromRow).filter((recipe) => recipe !== null);
  // Nothing below waits, so one person's recipes are never there while another person's reminder is worked out.
  setCustomMeals(customRecipes);
  try {
    return work(fromEntries(kitchen.entries, { ...emptyState(), customRecipes }));
  } finally {
    setCustomMeals([]);
  }
}

/** Null: nothing worth a notification. */
export const smartReminderFor = (userId: string, today: string): Promise<SmartReminder | null> =>
  withKitchen(userId, (state) => smartReminder(state, today));

/** What tonight's dinner still needs, and what to thaw for tomorrow if they want to hear about food at home. */
export const tonightKitchenFor = (userId: string, today: string, thaw: boolean): Promise<TonightKitchen | null> =>
  withKitchen(userId, (state) => tonightKitchen(state, today, thaw));

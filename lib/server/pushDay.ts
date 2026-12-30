import { PLAN_DAYS } from "@/lib/config";
import { libraryMeal } from "@/lib/data/library";
import { daysBetween } from "@/lib/dates";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import type { PushDay } from "@/lib/logic/pushSchedule";
import { totalMinutes } from "@/lib/mealTime";
import type { MealSlot, PlannedMeal } from "@/lib/types";
import { loadLibrary } from "./library";
import { asServer } from "./supabase";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
/** A dish that takes the afternoon was started long ago, so its minutes say nothing useful. */
const LONG_COOK = 90;

async function one<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not read a day for a reminder: ${error.message}`);
  return data as T | null;
}

/** One person's day as last synced: what is planned and what is done. Null when no plan covers that date. */
export async function pushDayFor(userId: string, date: string): Promise<PushDay | null> {
  const server = asServer();
  const [profile, log] = await Promise.all([
    one<{ start_date: string | null; plan: Record<string, Partial<Record<MealSlot, string>>> | null }>(
      server.from("profiles").select("start_date, plan").eq("user_id", userId).maybeSingle()),
    one<{ day_index: number | null; meals_eaten: Partial<Record<MealSlot, boolean>>; meal_swaps: Partial<Record<MealSlot, Partial<PlannedMeal>>>; steps_done: boolean }>(
      server.from("daily_logs").select("day_index, meals_eaten, meal_swaps, steps_done").eq("user_id", userId).eq("log_date", date).maybeSingle()),
  ]);
  if (!profile?.start_date) return null;
  const dayNumber = daysBetween(profile.start_date.slice(0, 10), date) + 1;
  const planned = dayNumber >= 1 && dayNumber <= PLAN_DAYS ? profile.plan?.[dayNumber] : undefined;
  const slots = SLOTS.filter((slot) => planned?.[slot]);
  if (!planned || !slots.length) return null;

  // A row of an earlier plan says nothing about this plan's meals.
  const own = log?.day_index === dayNumber ? log : null;
  await loadLibrary();
  const lastDinner = profile.plan?.[dayNumber - 1]?.dinner;
  const meals = await Promise.all(slots.map(async (slot): Promise<PushDay["meals"][number]> => {
    const now = { mealId: planned[slot]!, ...own?.meal_swaps?.[slot] };
    const eaten = own?.meals_eaten?.[slot] === true;
    if (now.fastFoodOrderId) return { slot, eaten };
    if (isCustomRecipeId(now.mealId)) {
      const recipe = await one<{ title: string; prep_minutes: number }>(
        server.from("custom_recipes").select("title, prep_minutes").eq("user_id", userId).eq("id", now.mealId).maybeSingle());
      return { slot, eaten, ...(recipe ? { name: recipe.title, minutes: recipe.prep_minutes } : {}) };
    }
    const meal = libraryMeal(now.mealId);
    if (!meal) return { slot, eaten };
    // A lunch that is last night's dinner only needs reheating.
    const minutes = totalMinutes(meal);
    const timed = !(slot === "lunch" && now.mealId === lastDinner) && minutes <= LONG_COOK;
    return { slot, eaten, name: meal.name, ...(timed ? { minutes } : {}) };
  }));
  return { dayNumber, meals, complete: meals.every((m) => m.eaten) && log?.steps_done === true };
}

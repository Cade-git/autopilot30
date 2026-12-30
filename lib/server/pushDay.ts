import { PLAN_DAYS } from "@/lib/config";
import { libraryMeal } from "@/lib/data/library";
import { addDays, daysBetween } from "@/lib/dates";
import { weekIndexFor } from "@/lib/groceries";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import type { PushDay, WeekAhead } from "@/lib/logic/pushSchedule";
import { nextShopWeek } from "@/lib/planView";
import { totalMinutes } from "@/lib/mealTime";
import type { MealSlot, PlannedMeal } from "@/lib/types";
import { loadLibrary } from "./library";
import { asServer } from "./supabase";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
/** A dish that takes the afternoon was started long ago, so its minutes say nothing useful. */
const LONG_COOK = 90;
/** Told about at five, this would be a late dinner. */
const START_EARLY = 150;

type Slots = Partial<Record<MealSlot, string>>;
type Swaps = Partial<Record<MealSlot, Partial<PlannedMeal>>>;

async function one<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T | null> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not read a day for a reminder: ${error.message}`);
  return data as T | null;
}

/** One person's day as last synced: what is planned and what is done. Null when no plan covers that date. */
export async function pushDayFor(userId: string, date: string): Promise<PushDay | null> {
  const server = asServer();
  const [profile, log] = await Promise.all([
    one<{ start_date: string | null; plan: Record<string, Slots> | null }>(
      server.from("profiles").select("start_date, plan").eq("user_id", userId).maybeSingle()),
    one<{ day_index: number | null; meals_eaten: Partial<Record<MealSlot, boolean>>; meal_swaps: Swaps; steps_done: boolean }>(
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
    if (now.fastFoodOrderId) return { slot, eaten, out: true };
    if (isCustomRecipeId(now.mealId)) {
      const recipe = await one<{ title: string; prep_minutes: number }>(
        server.from("custom_recipes").select("title, prep_minutes").eq("user_id", userId).eq("id", now.mealId).maybeSingle());
      return { slot, eaten, ...(recipe ? { name: recipe.title, minutes: recipe.prep_minutes } : {}) };
    }
    const meal = libraryMeal(now.mealId);
    if (!meal) return { slot, eaten };
    // A lunch that is last night's dinner only needs reheating.
    const minutes = totalMinutes(meal);
    const timed = !(slot === "lunch" && now.mealId === lastDinner) && minutes <= (slot === "dinner" ? START_EARLY : LONG_COOK);
    return { slot, eaten, name: meal.name, ...(timed ? { minutes } : {}), ...(minutes > START_EARLY ? { hours: Math.round(minutes / 60) } : {}) };
  }));
  return { dayNumber, meals, complete: meals.every((m) => m.eaten) && log?.steps_done === true };
}

/** For this long after a plan's last day, somebody who hasn't opened the app is told that the next month is waiting. */
const NEXT_MONTH_DAYS = 7;

/** The dinners of the seven days after `date`, with swaps. Null without a plan. */
export async function weekAheadFor(userId: string, date: string): Promise<WeekAhead | "next_month" | null> {
  const server = asServer();
  const [profile, logs] = await Promise.all([
    one<{ start_date: string | null; plan: Record<string, Slots> | null }>(
      server.from("profiles").select("start_date, plan").eq("user_id", userId).maybeSingle()),
    one<{ day_index: number | null; meal_swaps: Swaps }[]>(
      server.from("daily_logs").select("day_index, meal_swaps").eq("user_id", userId).gt("log_date", date).lte("log_date", addDays(date, 7))),
  ]);
  if (!profile?.start_date || !profile.plan) return null;
  const today = daysBetween(profile.start_date.slice(0, 10), date) + 1;
  if (today >= PLAN_DAYS) return today < PLAN_DAYS + NEXT_MONTH_DAYS ? "next_month" : null;
  await loadLibrary();
  const days = Array.from({ length: 7 }, (_, i) => today + 1 + i).filter((n) => n >= 1 && profile.plan![n]?.dinner);
  if (!days.length) return null;
  const planned = days.map((n) => ({ n, now: { mealId: profile.plan![n].dinner!, ...logs?.find((log) => log.day_index === n)?.meal_swaps?.dinner } }));
  const own = planned.map(({ now }) => now.mealId).filter(isCustomRecipeId);
  const recipes = own.length ? await one<{ id: string; title: string }[]>(server.from("custom_recipes").select("id, title").eq("user_id", userId).in("id", own)) : [];
  return {
    dinners: planned.map(({ n, now }) => {
      const name = now.fastFoodOrderId ? undefined : libraryMeal(now.mealId)?.name ?? recipes?.find((recipe) => recipe.id === now.mealId)?.title;
      return { date: addDays(date, n - today), ...(name ? { name } : {}) };
    }),
    week: (nextShopWeek(Math.max(1, today)) ?? weekIndexFor(days[0])) + 1,
  };
}

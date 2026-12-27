import { getFastFood } from "../data/fastFood";
import { MEALS } from "../data/meals";
import type { Adjustment, MealSlot } from "../types";
import { PUSH_COPY, type DueSend, type PushSlot } from "./pushSchedule";

/** One person's day as the database gives it (push_day). */
export interface PushDay {
  day: number | null;
  calorieTarget: number | null;
  stepTarget: number | null;
  adjustments: Pick<Adjustment, "approved" | "startsOn" | "calorieTarget" | "stepTarget">[];
  meals: { slot: MealSlot; mealId: string; fastFoodOrderId: string | null; eaten: boolean }[] | null;
  recipes: Record<string, string>;
}
export interface PushMessage { title: string; body: string; url: string }

const NAMES = new Map(MEALS.map((m) => [m.id, m.name]));
const ORDER: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

/**
 * The text of a reminder, or null when there is nothing to remind of: that meal is eaten or not in the plan, or there
 * is no plan for that day.
 */
export function pushMessage(slot: PushSlot, date: string, d: PushDay): PushMessage | null {
  const copy = PUSH_COPY[slot];
  if (!d.meals?.length) return null;
  const nameOf = (m: NonNullable<PushDay["meals"]>[number]) => {
    const order = m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId) : undefined;
    return order ? `${order.chain}: ${order.order}` : NAMES.get(m.mealId) ?? d.recipes[m.mealId] ?? "your own recipe";
  };
  if (slot === "breakfast" || slot === "lunch" || slot === "dinner") {
    const meal = d.meals.find((m) => m.slot === slot);
    return meal && !meal.eaten ? { ...copy, body: `Today: ${nameOf(meal)}.` } : null;
  }
  if (slot !== "morning_summary") return copy;
  const change = d.adjustments.filter((a) => a.approved && a.startsOn <= date).at(-1);
  const calories = change?.calorieTarget ?? d.calorieTarget;
  const steps = change?.stepTarget ?? d.stepTarget;
  const meals = [...d.meals].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot)).map(nameOf).join(", ");
  const goals = [calories && `${Math.round(calories).toLocaleString("en-US")} calories`, steps && `${Math.round(steps).toLocaleString("en-US")} steps`];
  return { ...copy, title: `Day ${d.day}: today's plan`, body: [`${meals}.`, goals.filter(Boolean).join(", ")].filter(Boolean).join(" ") };
}

/** Reminders that would arrive together and say the same thing become one. All of them count as sent. */
export function combine(due: readonly DueSend[]): { send: DueSend[]; covered: DueSend[] } {
  const has = (slot: PushSlot) => due.some((d) => d.slot === slot);
  const covered = due.filter((d) => (d.slot === "breakfast" && has("morning_summary")) || (d.slot === "hydration_nudge" && has("afternoon_checkin")));
  return { send: due.filter((d) => !covered.includes(d)), covered };
}

"use client";

import { useToast } from "@/components/ui/Toast";
import { parseDateKey } from "@/lib/dates";
import { SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";

export const dayName = (date: string, today: string) => (date === today ? "today" : parseDateKey(date).toLocaleDateString("en-US", { weekday: "long" }));

/** Adds a recipe to the coming week and says where it went. */
export function useAddToWeek() {
  const app = useApp();
  const toast = useToast();
  return (recipeId: string) => {
    const plan = app.state?.plan ?? [];
    const undos = new Map(plan.map((day) => [day.date, app.rememberDay(day.date)]));
    const added = app.addToThisWeek(recipeId);
    if (!added) return toast("Every meal this week is already eaten or eaten out.");
    if ("already" in added) return toast(`It's already on your plan for ${dayName(added.already, app.today)}.`);
    toast(`Added to ${dayName(added.date, app.today)}'s ${SLOT_LABEL[added.slot].toLowerCase()}. Your grocery list is updated.`, { actionLabel: "Undo", onAction: undos.get(added.date)! });
  };
}

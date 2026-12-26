"use client";

import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";

/** Swap a planned meal and offer a 1-tap Undo toast. */
export function useMealSwap() {
  const app = useApp();
  const toast = useToast();

  return (date: string, slot: MealSlot) => {
    const planned = app.state?.plan.find((day) => day.date === date)?.meals.find((meal) => meal.slot === slot);
    if (!planned) return null;
    const previousId = planned.mealId;
    const previousCount = planned.swapCount;
    const next = app.swapMeal(date, slot);
    if (!next) {
      toast("No close swap available for this meal.");
      return null;
    }
    toast(`Swapped to ${next.name}`, {
      actionLabel: "Undo",
      onAction: () => app.undoSwap(date, slot, previousId, previousCount),
    });
    return next;
  };
}

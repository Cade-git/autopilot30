"use client";

import { useMemo } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { isFavoriteMeal } from "@/lib/logic/favorites";
import { hasAllergies } from "@/lib/logic/allergens";
import { fitOf } from "@/lib/logic/personal";
import { getMeal, listSwapOptions, recentMealIds, SLOT_LABEL, mealsForPlan } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";
import { Dish } from "./Dish";
import { FavoriteBadge } from "./FavoriteBadge";

export function SwapMealSheet({
  date,
  slot,
  onClose,
}: {
  date: string;
  slot: MealSlot;
  onClose: () => void;
}) {
  const app = useApp();
  const toast = useToast();
  const state = app.state;
  const day = state?.plan.find((d) => d.date === date);
  const planned = day?.meals.find((m) => m.slot === slot);

  const options = useMemo(() => {
    if (!state?.profile || !day) return [];
    return listSwapOptions(day, slot, state.profile, mealsForPlan(state.customRecipes), {
      recentMealIds: recentMealIds(state.plan, day.dayNumber),
      favoriteMealIds: state.favoriteMealIds,
      foodDislikes: state.foodDislikes,
      foodLikes: state.foodLikes,
      fit: fitOf(state.personal),
    });
  }, [day, slot, state]);

  if (!state || !day || !planned) return null;
  const current = getMeal(planned.mealId);

  function pick(mealId: string) {
    const previousId = planned!.mealId;
    const previousCount = planned!.swapCount;
    const next = app.chooseSwapMeal(date, slot, mealId);
    onClose();
    if (!next) {
      toast("No close swap available for this meal.");
      return;
    }
    toast(`Swapped to ${next.name}`, {
      actionLabel: "Undo",
      onAction: () => app.undoSwap(date, slot, previousId, previousCount),
    });
  }

  return (
    <Sheet title={`Swap ${SLOT_LABEL[slot]}`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        Replacing {current.name}. Favorites stay near the top.
      </p>
      {!options.length && (
        <p className="py-6 text-center text-muted">
          {hasAllergies(state.personal)
            ? "No other meal here is both close in calories and safe with your allergies. Your own recipes can fill the gap."
            : "No close swap available for this meal."}
        </p>
      )}
      <ul className="space-y-2">
        {options.map((meal) => {
          const favorite = isFavoriteMeal(state.favoriteMealIds, meal.id);
          return (
            <li key={meal.id}>
              <button
                type="button"
                onClick={() => pick(meal.id)}
                className="btn-sheen flex min-h-11 w-full items-center gap-3 rounded-[18px] border border-line px-3 py-2 text-left"
              >
                <Dish meal={meal} className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{meal.name}</span>
                    {favorite && <FavoriteBadge />}
                  </span>
                  <span className="mt-0.5 block text-[13px] tabular-nums text-muted">
                    {meal.calories} kcal · {meal.proteinG} g protein
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

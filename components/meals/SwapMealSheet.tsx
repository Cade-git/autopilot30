"use client";

import { useMemo } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { swapGroups, type SwapChoice } from "@/lib/kitchen";
import { isFavoriteMeal } from "@/lib/logic/favorites";
import { shortTime } from "@/lib/mealTime";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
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
  const { today } = app;
  const planned = state?.plan.find((d) => d.date === date)?.meals.find((m) => m.slot === slot);
  const groups = useMemo(() => (state ? swapGroups(state, date, slot, today) : null), [state, date, slot, today]);

  if (!state || !planned || !groups) return null;
  const current = getMeal(planned.mealId);

  function pick({ meal, missing }: SwapChoice) {
    const undo = app.rememberDay(date);
    const next = app.chooseSwapMeal(date, slot, meal.id);
    onClose();
    if (!next) return;
    const [item] = missing;
    const added = missing.length === 1 ? ` ${item.charAt(0).toUpperCase()}${item.slice(1)} is on your list.` : "";
    toast(`Swapped to ${next.name}.${added}`, { actionLabel: "Undo", onAction: undo });
  }

  const known = groups.have.length > 0 || groups.one.length > 0;
  const sections: [string | null, SwapChoice[]][] = [
    ["You have everything", groups.have],
    ["Missing 1 item", groups.one],
    [known ? "Needs a few things" : null, groups.rest],
  ];

  return (
    <Sheet title={`Swap ${SLOT_LABEL[slot]}`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        Replacing {current.name}. {known ? "Meals you can make with food you bought come first." : "Favorites stay near the top."}
      </p>
      {sections.every(([, choices]) => !choices.length) && (
        <p className="py-6 text-center text-muted">The foods you avoid rule out every other {SLOT_LABEL[slot].toLowerCase()}. Take one off in Settings to see more.</p>
      )}
      <div className="space-y-4">
        {sections.map(([title, choices]) => choices.length > 0 && (
          <section key={title ?? "all"} aria-label={title ?? "Meals"}>
            {title && <h3 className="mb-2 text-sm font-semibold">{title}</h3>}
            <ul className="space-y-2">
              {choices.map((choice) => {
                const { meal, portion, missing } = choice;
                return (
                  <li key={meal.id}>
                    <button
                      type="button"
                      onClick={() => pick(choice)}
                      className="btn-sheen flex min-h-11 w-full items-center gap-3 rounded-[18px] border border-line px-3 py-2 text-left"
                    >
                      <Dish meal={meal} className="size-12" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-semibold">{meal.name}</span>
                          {isFavoriteMeal(state.favoriteMealIds, meal.id) && <FavoriteBadge />}
                        </span>
                        <span className="mt-0.5 block text-[13px] tabular-nums text-muted">
                          {shortTime(meal)} · {Math.round(meal.calories * portion)} kcal · {Math.round(meal.proteinG * portion)} g protein
                        </span>
                        {missing.length === 1 && <span className="block text-[13px] text-link">Adds {missing[0]} to your list</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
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

/** What fits on the tallest phone as the sheet arrives. The rest is drawn right behind it, so the tap answers at once. */
const FIRST_ROWS = 8;
const EAGER_ROWS = 6;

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
  // From tablets up the sheet is centered and as tall as its rows, so more of them later would move it.
  const [all, setAll] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setAll(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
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
  const everything: [string | null, SwapChoice[]][] = [
    ["You have everything", groups.have],
    ["Missing 1 item", groups.one],
    [known ? "Needs a few things" : null, groups.rest],
  ];
  let room = all ? Infinity : FIRST_ROWS;
  const sections = everything.map(([title, choices]): [string | null, SwapChoice[]] => {
    const shown = choices.slice(0, Math.max(0, room));
    room -= choices.length;
    return [title, shown];
  });
  // The first rows are on screen as the sheet arrives, so their photos are asked for at once.
  const early = new Set(sections.flatMap(([, choices]) => choices).slice(0, EAGER_ROWS).map((choice) => choice.meal.id));

  return (
    <Sheet title={`Swap ${SLOT_LABEL[slot]}`} onClose={onClose}>
      <p className="mb-3 text-pretty text-sm text-muted">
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
                      className="btn-sheen flex min-h-11 w-full items-start gap-3 rounded-inner border border-line p-2.5 text-left transition-[transform,background-color] duration-press active:scale-[0.978] active:bg-pale [@media(hover:hover)]:hover:bg-pale/60"
                    >
                      <Dish meal={meal} className="size-16" eager={early.has(meal.id)} decorative />
                      <span className="min-w-0 flex-1 self-center">
                        <span className="line-clamp-3 break-words font-semibold leading-snug">{meal.name}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption tabular-nums text-muted">
                          {isFavoriteMeal(state.favoriteMealIds, meal.id) && <FavoriteBadge />}
                          <span>{shortTime(meal)} · {Math.round(meal.calories * portion)} kcal · {Math.round(meal.proteinG * portion)} g protein</span>
                        </span>
                        {missing.length === 1 && <span className="mt-0.5 block text-caption text-link">Adds {missing[0]} to your list</span>}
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

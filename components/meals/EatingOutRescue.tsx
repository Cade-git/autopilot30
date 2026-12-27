"use client";

import { useMemo, useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { FAST_FOOD_NOTE, FastFoodCard, NO_VEGETARIAN_ORDERS } from "@/components/meals/FastFoodCard";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { targetsOn } from "@/lib/checkin";
import { rankEatingOutOrders, remainingDayBudget } from "@/lib/eatingOut";
import { hasAllergies, RESTAURANT_NOTE } from "@/lib/logic/allergens";
import { computeEatenMacros } from "@/lib/logic";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { FastFoodOrder, MealSlot } from "@/lib/types";

export function EatingOutRescue({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const dayNumber = currentDayNumber(state.profile.startDate, app.today);
  const day = state.plan[dayNumber - 1];
  const log = state.logs[day.date];
  const targets = targetsOn(state, day.date);
  const eaten = computeEatenMacros(day, targets.calorieTarget, log?.extraFoods);
  const budget = remainingDayBudget(targets.calorieTarget, targets.proteinFloorG, eaten.calories, eaten.proteinG);
  const ranked = useMemo(
    () => rankEatingOutOrders(state.profile.dietPreference, state.foodDislikes, budget),
    [budget, state.foodDislikes, state.profile.dietPreference],
  );
  const [chain, setChain] = useState<string | null>(null);
  const chains = [...new Set(ranked.map((row) => row.order.chain))];
  const visible = chain ? ranked.filter((row) => row.order.chain === chain) : ranked;
  const nextSlot = day.meals.find((meal) => !meal.eaten)?.slot ?? day.meals[day.meals.length - 1]?.slot;

  function apply(order: FastFoodOrder, mode: "log" | "swap") {
    if (!nextSlot) return;
    const planned = day.meals.find((meal) => meal.slot === nextSlot);
    const previousOrder = planned?.fastFoodOrderId;
    const wasEaten = !!planned?.eaten;
    app.setFastFood(day.date, nextSlot, order.id);
    if (mode === "log" && planned && !planned.eaten) app.toggleEaten(day.date, nextSlot);
    toast(
      mode === "log"
        ? `${order.chain} logged as today's ${SLOT_LABEL[nextSlot].toLowerCase()}.`
        : `${order.chain} swapped into today's ${SLOT_LABEL[nextSlot].toLowerCase()}.`,
      {
        actionLabel: "Undo",
        onAction: () => {
          app.setFastFood(day.date, nextSlot, previousOrder);
          if (mode === "log" && !wasEaten) app.toggleEaten(day.date, nextSlot);
        },
      },
    );
  }

  if (hasAllergies(state.personal)) return <Card className="py-8 text-center text-muted">{RESTAURANT_NOTE}</Card>;
  if (!ranked.length) return <Card className="py-10 text-center text-muted">{NO_VEGETARIAN_ORDERS}</Card>;

  return (
    <>
      <div className="pt-1">
        <h2 className="font-serif text-lg font-medium">Eating-Out Rescue</h2>
        <p className="text-sm text-muted">
          High-protein orders matched to today&apos;s remaining {budget.remainingCalories.toLocaleString("en-US")} kcal
          {budget.remainingProteinG > 0 ? ` · ${budget.remainingProteinG} g protein still to go` : ""}.
        </p>
      </div>
      <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setChain(null)}
          className={`min-h-11 shrink-0 rounded-full border px-3 text-sm font-semibold ${chain === null ? "border-action bg-pale text-action" : "border-line bg-surface text-ink"}`}
        >
          All
        </button>
        {chains.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setChain(name)}
            className={`min-h-11 shrink-0 rounded-full border px-3 text-sm font-semibold ${chain === name ? "border-action bg-pale text-action" : "border-line bg-surface text-ink"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {visible.map(({ order, fitsBudget }) => (
          <div key={order.id} className={fitsBudget ? "rounded-card ring-2 ring-action/40" : ""}>
            <FastFoodCard
              order={order}
              badge={fitsBudget ? "Fits remaining calories" : "Over remaining calories"}
              action="Log to Today"
              onAction={() => apply(order, "log")}
              secondaryAction="Swap into Today"
              onSecondary={() => apply(order, "swap")}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">{FAST_FOOD_NOTE}</p>
    </>
  );
}

export function nextUneatenSlot(meals: { slot: MealSlot; eaten: boolean }[]): MealSlot | undefined {
  return meals.find((meal) => !meal.eaten)?.slot ?? meals[meals.length - 1]?.slot;
}

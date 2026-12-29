"use client";

import type { ReadyState } from "@/components/layout/AppScreen";
import { OrderFinder } from "@/components/meals/OrderFinder";
import { useToast } from "@/components/ui/Toast";
import { cycleStartDateOf } from "@/lib/cycle";
import { roomFor } from "@/lib/kitchen";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { FastFoodOrder, MealSlot } from "@/lib/types";

export function EatingOutRescue({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const day = state.plan[currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, app.today) - 1];
  const slot = nextUneatenSlot(day.meals)!;
  const name = SLOT_LABEL[slot].toLowerCase();
  const room = roomFor(state, day.date, slot);

  function apply(order: FastFoodOrder, eaten: boolean) {
    const undo = app.rememberDay(day.date);
    if (eaten) app.ateSomethingElse(day.date, slot, { orderId: order.id });
    else app.setFastFood(day.date, slot, order.id);
    toast(eaten ? `${order.chain} is today's ${name}. The rest of today is resized.` : `${order.chain} is planned for ${name}. The rest of today is resized.`, { actionLabel: "Undo", onAction: undo });
  }

  return (
    <>
      <div className="pt-1">
        <h2 className="font-serif text-lg font-medium">Eating-Out Rescue</h2>
        <p className="text-sm text-muted">
          The orders regulars know about. You have room for about {room.remainingCalories.toLocaleString("en-US")} kcal at {name}, so the best fits come first.
        </p>
      </div>
      <OrderFinder
        diet={state.profile.dietPreference}
        foodDislikes={state.foodDislikes}
        room={room}
        action="I ate this"
        onPick={(order) => apply(order, true)}
        secondaryAction={`Plan it for ${name}`}
        onSecondary={(order) => apply(order, false)}
        className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3"
      />
    </>
  );
}

export function nextUneatenSlot(meals: { slot: MealSlot; eaten: boolean }[]): MealSlot | undefined {
  return meals.find((meal) => !meal.eaten)?.slot ?? meals[meals.length - 1]?.slot;
}

"use client";

import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { OrderFinder } from "@/components/meals/OrderFinder";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { cycleStartDateOf } from "@/lib/cycle";
import { roomFor } from "@/lib/kitchen";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { FastFoodOrder, MealSlot } from "@/lib/types";

export function EatingOutRescue({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const [picked, setPicked] = useState<MealSlot | null>(null);
  const day = state.plan[currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, app.today) - 1];
  const open = day.meals.filter((meal) => !meal.eaten).map((meal) => meal.slot);
  const slot = picked && open.includes(picked) ? picked : eatingOutSlot(day.meals, new Date().getHours())!;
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
        {/* The chosen tab already says this, so a short screen spends the line on the orders. It is still read out. */}
        <h2 className="font-serif text-lg font-medium [@media(max-height:600px)]:sr-only">Eating-Out Rescue</h2>
        <p className="text-sm text-muted">
          Orders that fit your plan. You have room for about {room.remainingCalories.toLocaleString("en-US")} kcal at {name}, so the best fits come first.
        </p>
      </div>
      {open.length > 1 && (
        <SlidingPills
          items={open.map((id) => ({ id, label: SLOT_LABEL[id] }))}
          value={slot}
          onChange={setPicked}
          layoutId="eating-out-meal"
          ariaLabel="Which meal are you eating out?"
          role="radiogroup"
          className="w-full sm:max-w-md"
          itemClassName="min-w-0 px-1 text-caption sm:text-sm"
        />
      )}
      <OrderFinder
        key={slot}
        diet={state.profile.dietPreference}
        foodDislikes={state.foodDislikes}
        slot={slot}
        room={room}
        action={`I ate this for ${name}`}
        onPick={(order) => apply(order, true)}
        secondaryAction={open.length ? `Plan it for ${name}` : undefined}
        onSecondary={(order) => apply(order, false)}
        className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3"
      />
    </>
  );
}

/** From this hour, somebody looking for a place to eat is thinking of dinner. */
const DINNER_FROM = 11;

/** The meal to plan first: the next one, or dinner once breakfast is behind them. */
export function eatingOutSlot(meals: { slot: MealSlot; eaten: boolean }[], hour: number): MealSlot | undefined {
  const open = (slot: MealSlot) => meals.some((meal) => meal.slot === slot && !meal.eaten);
  const hadBreakfast = meals.some((meal) => meal.slot === "breakfast" && meal.eaten);
  if (open("dinner") && (hadBreakfast || hour >= DINNER_FROM)) return "dinner";
  return meals.find((meal) => !meal.eaten)?.slot ?? meals[meals.length - 1]?.slot;
}

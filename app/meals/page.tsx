"use client";

import { useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { FAST_FOOD_NOTE, FastFoodCard, NO_VEGETARIAN_ORDERS } from "@/components/meals/FastFoodCard";
import { FilterPills } from "@/components/meals/FilterPills";
import type { MealFilter } from "@/components/meals/FilterPills";
import { MealLibraryCard } from "@/components/meals/MealLibraryCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/meals";
import { currentDayNumber, fastFoodAllowed, fitsSlot, getMeal, passesDietFilter, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { FastFoodOrder } from "@/lib/types";

const TABS = [["library", "Meal Library"], ["fast-food", "Stuck Out / Fast Food"]] as const;

export default function MealsPage() {
  return <AppScreen>{(state) => <Meals state={state} />}</AppScreen>;
}

function Meals({ state }: { state: ReadyState }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("library");
  return (
    <>
      <h1 className="screen-title">Meals</h1>
      <div role="tablist" className="flex max-w-md rounded-full bg-inset p-1">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 flex-1 rounded-full px-1 text-sm font-semibold transition-colors ${tab === id ? "bg-white shadow-card" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "library" ? <Library state={state} /> : <FastFood state={state} />}
    </>
  );
}

function Library({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const diet = state.profile.dietPreference;
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];
  const [filter, setFilter] = useState<MealFilter>({ slot: null, tags: [] });
  const [showAll, setShowAll] = useState(false);

  const meals = MEALS.filter(
    (m) =>
      (showAll || passesDietFilter(m, diet)) &&
      (!filter.slot || fitsSlot(m, filter.slot)) &&
      filter.tags.every((t) => m.tags.includes(t)),
  );
  // Standard and no-pork hide nothing today, so the toggle would do nothing.
  const hidesSome = MEALS.some((m) => !passesDietFilter(m, diet));

  function handleUse(mealId: string) {
    const slot = app.placeMeal(day.date, mealId);
    toast(slot ? `Added as today's ${SLOT_LABEL[slot].toLowerCase()}.` : "Already on today's plan.");
  }

  return (
    <>
      <FilterPills value={filter} onChange={setFilter} />
      {hidesSome && (
        <label className="flex min-h-11 max-w-md cursor-pointer items-center justify-between text-sm font-medium">
          Show all meals
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-6 accent-brand" />
        </label>
      )}
      <div className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {meals.map((m) => <MealLibraryCard key={m.id} meal={m} fitsDiet={passesDietFilter(m, diet)} onUse={() => handleUse(m.id)} />)}
      </div>
      {!meals.length && <p className="py-10 text-center text-muted">No meals match those filters. Try removing one.</p>}
    </>
  );
}

function FastFood({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const [picked, setPicked] = useState<FastFoodOrder | null>(null);
  const orders = FAST_FOOD.filter((f) => fastFoodAllowed(f, state.profile.dietPreference));
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];

  if (!orders.length) return <Card className="py-10 text-center text-muted">{NO_VEGETARIAN_ORDERS}</Card>;
  return (
    <>
      <div className="pt-1">
        <h2 className="text-lg font-bold">Stuck out? Order one of these.</h2>
        <p className="text-sm text-muted">Under 600 calories, high protein, zero guilt.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {orders.map((o) => <FastFoodCard key={o.id} order={o} action="Log as a meal" onAction={() => setPicked(o)} />)}
      </div>
      <p className="text-xs text-muted">{FAST_FOOD_NOTE}</p>
      {picked && (
        <Sheet title="Which meal does it replace?" onClose={() => setPicked(null)}>
          <div className="space-y-2">
            {day.meals.map((pm) => (
              <Button
                key={pm.slot}
                variant="neutral"
                className="!justify-start !rounded-control text-left"
                onClick={() => {
                  app.setFastFood(day.date, pm.slot, picked.id);
                  toast(`${picked.chain} is now today's ${SLOT_LABEL[pm.slot].toLowerCase()}.`);
                  setPicked(null);
                }}
              >
                <span className="py-2">
                  <span className="block font-semibold">{SLOT_LABEL[pm.slot]}</span>
                  <span className="block text-sm text-muted">
                    {pm.fastFoodOrderId ? FAST_FOOD.find((f) => f.id === pm.fastFoodOrderId)?.chain : getMeal(pm.mealId).name}
                  </span>
                </span>
              </Button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

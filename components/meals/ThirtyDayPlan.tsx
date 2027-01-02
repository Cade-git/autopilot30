"use client";

import { ChevronDown, RefreshCw, Store } from "lucide-react";
import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { SlidingPills } from "@/components/ui/SlidingPills";
import type { ReactNode } from "react";
import { pairSplit, type PairSplit } from "@/lib/batch";
import { CALORIE_FLOOR } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { getFastFood } from "@/lib/data/fastFood";
import { WEEK_COUNT, weekIndexFor, weekRange } from "@/lib/groceries";
import { computeDayMacros, scaleMealMacros } from "@/lib/logic";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { cycleStartDateOf } from "@/lib/cycle";
import { currentDayNumber, getMeal, SLOT_LABEL } from "@/lib/plan";
import { canSwapPlanDay, defaultPlanDay } from "@/lib/planView";
import type { Eater } from "@/lib/portionCues";
import { dayPortions, slotBudget, swapDayNote } from "@/lib/portions";
import { useApp } from "@/lib/store";
import type { MealSlot, PlannedMeal } from "@/lib/types";
import { Dish } from "./Dish";
import { DislikedMealNote } from "./DislikeNotes";
import { BatchPill } from "./BatchPill";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { formatKcal, roundMacro } from "./macroFormat";
import { Plates } from "@/components/household/Plates";
import { tableOn } from "@/components/household/tableOn";
import type { MealTable } from "@/lib/household";
import { MealDetails } from "./MealDetails";
import { dayPillText } from "./mealsView";
import { PillFade } from "./PillFade";
import { RecipePlanControl, useRebuildOnTop, YourRecipeBadge } from "./RecipePlanControl";
import { TasteButtons } from "./TasteButtons";
import { SwapMealSheet } from "./SwapMealSheet";
import { WholeWords } from "./WholeWords";

export function ThirtyDayPlan({ state }: { state: ReadyState }) {
  const app = useApp();
  const { household } = app;
  const currentDay = currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, app.today);
  const [dayNumber, setDayNumber] = useState(() => defaultPlanDay(currentDay));
  const [swapping, setSwapping] = useState<MealSlot | null>(null);
  const week = weekIndexFor(dayNumber);
  const { from, to } = weekRange(week);
  const day = state.plan[dayNumber - 1];
  const targets = targetsOn(state, day.date);
  const portions = dayPortions(day, targets.calorieTarget, targets.proteinFloorG);
  const macros = computeDayMacros(day, targets.calorieTarget, targets.proteinFloorG);
  const canSwap = canSwapPlanDay(dayNumber, currentDay);
  const pairOn = (slot: MealSlot) => pairSplit(state.plan, day, slot, (date) => targetsOn(state, date), CALORIE_FLOOR[state.profile.sex]);
  const rebuildPending = useRebuildOnTop(state);

  function selectWeek(nextWeek: number) {
    const range = weekRange(nextWeek);
    const nextDay = currentDay >= range.from && currentDay <= range.to ? currentDay : range.from;
    setDayNumber(nextDay);
  }

  function swap(slot: MealSlot) {
    if (!canSwap) return;
    setSwapping(slot);
  }

  return (
    <div className="space-y-3 max-[359px]:space-y-2 [@media(max-height:700px)]:space-y-2">
      {/* Above the week only while it is asking for something. Otherwise the plan opens on food and this waits under it. */}
      {rebuildPending && <RecipePlanControl state={state} />}
      {/* The week and its days: one under the other on a phone, side by side from a tablet up, where both fit. */}
      <div className="flex flex-col gap-3 max-[359px]:gap-2 [@media(max-height:700px)]:gap-2 md:flex-row md:items-center md:!gap-3">
      <PillFade>
        <SlidingPills
          items={Array.from({ length: WEEK_COUNT }, (_, i) => ({ id: String(i), label: `Week ${i + 1}` }))}
          value={String(week)}
          onChange={(id) => selectWeek(Number(id))}
          layoutId="plan-week-switch"
          ariaLabel="Plan week"
          role="group"
          scroll
          className="w-full sm:!w-fit"
          itemClassName="min-w-0 flex-1 px-1 text-micro min-[360px]:text-caption sm:flex-none sm:px-3.5 sm:text-sm md:px-2.5 xl:px-3.5"
        />
      </PillFade>
      {/* Seven days at 44px each are wider than the narrowest phone's column: there the bar stays in the column and scrolls, with the chosen day in view. */}
      <PillFade>
        <SlidingPills
          items={Array.from({ length: to - from + 1 }, (_, i) => {
            const n = from + i;
            const { weekday, spoken } = dayPillText(n, state.plan[n - 1]?.date ?? "");
            return {
              id: String(n),
              label: (
                <span className="flex flex-col items-center leading-none">
                  <span className="text-micro font-medium" aria-hidden>{weekday}</span>
                  <span className="text-body-sm tabular-nums" aria-hidden>{n}</span>
                  <span className="sr-only">{spoken}</span>
                </span>
              ),
            };
          })}
          value={String(dayNumber)}
          onChange={(id) => setDayNumber(Number(id))}
          layoutId="plan-day-switch"
          ariaLabel={`Days ${from} to ${to}`}
          role="group"
          scroll
          className="w-full sm:!w-fit"
          // A full week shares the bar out. The two days of week 5 keep their own width, so they read as days and not as a two-way switch.
          itemClassName={`min-h-12 min-w-11 sm:flex-none sm:px-3.5 md:px-2 xl:px-3.5 ${to - from === 6 ? "flex-1 px-1" : "flex-none px-3.5"}`}
        />
      </PillFade>
      </div>

      {/* One line from a tablet up. */}
      <div className="px-1 pt-1 max-[359px]:pt-0 md:flex md:flex-wrap md:items-baseline md:gap-x-4 [@media(max-height:700px)]:pt-0">
        <h2 className="font-sans text-callout font-semibold tracking-normal tabular-nums">
          Day {day.dayNumber}
          {dayNumber === currentDay ? " · Today" : dayNumber < currentDay ? " · Past day" : " · Upcoming"}
        </h2>
        <p className="mt-0.5 text-caption tabular-nums text-muted md:mt-0">
          {formatKcal(macros.calories)} planned · Target {targets.calorieTarget.toLocaleString("en-US")} kcal
        </p>
        <p className="text-caption tabular-nums text-muted">
          {roundMacro(macros.proteinG)} g protein · floor {targets.proteinFloorG} g
        </p>
        {swapDayNote(day, targets.calorieTarget, targets.proteinFloorG) && (
          <p className="mt-1 text-sm text-muted md:basis-full">{swapDayNote(day, targets.calorieTarget, targets.proteinFloorG)}</p>
        )}
      </div>

      {/* One list. On a wide screen it is two stacks side by side, so an open recipe makes its own stack longer and leaves no hole beside it. */}
      <div role="list" className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 md:items-start lg:gap-4">
        {mealColumns(day.meals).map((column, i) => (
          <div key={i} role="presentation" className="contents md:flex md:min-w-0 md:flex-col md:gap-3 lg:gap-4">
            {column.map((planned) => (
              <div role="listitem" key={`${day.date}-${planned.slot}`}>
                <PlanMealCard
                  planned={planned}
                  note={canSwap ? <DislikedMealNote planned={planned} state={state} /> : undefined}
                  portion={portions[planned.slot].portion}
                  slotBudgetKcal={slotBudget(day, planned.slot, targets.calorieTarget)}
                  pair={pairOn(planned.slot)}
                  table={tableOn(state, household, day, planned, portions[planned.slot].portion, pairOn(planned.slot)?.savedPortion)}
                  eater={{ dislikes: state.foodDislikes, diet: state.profile.dietPreference }}
                  canSwap={canSwap && !planned.fastFoodOrderId}
                  onSwap={() => swap(planned.slot)}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      {!rebuildPending && <RecipePlanControl state={state} />}
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </div>
  );
}

/** The day's meals as two stacks for a wide screen, in the order of the day: the first half, then the rest. */
export function mealColumns<T>(meals: readonly T[]): [T[], T[]] {
  const half = Math.ceil(meals.length / 2);
  return [meals.slice(0, half), meals.slice(half)];
}

function PlanMealCard({
  planned,
  note,
  portion,
  slotBudgetKcal,
  pair,
  eater,
  table,
  canSwap,
  onSwap,
}: {
  planned: PlannedMeal;
  note?: ReactNode;
  portion: number;
  slotBudgetKcal: number;
  pair?: PairSplit;
  eater: Eater;
  table: MealTable | null;
  canSwap: boolean;
  onSwap: () => void;
}) {
  const [open, setOpen] = useState(false);
  const meal = getMeal(planned.mealId);
  /** Their own recipes have none, so Swap fits in the row beside the heart. */
  const thumbs = !isCustomRecipeId(meal.id);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const scaled = scaleMealMacros(meal, portion);
  // One picture size for every card, photo or not, so titles share a left edge and the list keeps one rhythm.
  const tile = "size-20 !rounded-inner min-[360px]:size-24 sm:size-28 md:size-24 xl:size-28";

  return (
    <Card>
      <div className="flex items-start gap-1">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {order ? (
            <span className={`grid shrink-0 place-items-center bg-inset text-muted ${tile}`} aria-hidden><Store size={24} strokeWidth={1.75} /></span>
          ) : (
            <Dish meal={meal} className={tile} />
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-micro text-muted">
              {SLOT_LABEL[planned.slot]}
              {!order && (table ? ` · for ${table.count}` : " · 1 plate")}
            </p>
            {!order && isCustomRecipeId(meal.id) && <p className="mb-1 mt-0.5"><YourRecipeBadge mealId={meal.id} /></p>}
            <h3 className="card-title mt-0.5 break-words">{order ? order.chain : <WholeWords>{meal.name}</WholeWords>}</h3>
            <p className="mt-1 text-caption tabular-nums text-muted">
              {order
                ? `${order.calories} kcal · ${order.proteinG} g protein`
                : `${roundMacro(scaled.calories)} kcal · ${roundMacro(scaled.proteinG)} g protein`}
            </p>
            {!order && planned.batchRole && <p className="mt-2"><BatchPill role={planned.batchRole} table={table} /></p>}
          </div>
        </div>
      </div>
      {note}
      {!order && (
        <>
          {/* One row of controls where it fits. Where the thumbs need the room, Swap takes the row under it, still above the recipe. */}
          <div className={`mt-1 flex flex-wrap items-center min-[360px]:gap-x-1 ${open ? "pb-3" : ""}`}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="mr-auto flex min-h-11 items-center gap-0.5 text-body-sm font-semibold text-action min-[360px]:gap-1"
            >
              {open ? "Hide recipe" : "How to make it"}
              <ChevronDown size={18} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {canSwap && (
              <Button variant="neutral" size="md" className={`order-last mt-1 w-full shrink-0 ${thumbs
                ? "sm:order-none sm:mt-0 sm:w-auto md:order-last md:mt-1 md:w-full xl:order-none xl:mt-0 xl:w-auto xl:px-3.5"
                : "min-[375px]:order-none min-[375px]:mt-0 min-[375px]:w-auto min-[375px]:px-3 min-[390px]:px-3.5 md:px-3 xl:px-3.5"}`} onClick={onSwap}>
                <RefreshCw size={16} aria-hidden /> Swap Meal
              </Button>
            )}
            <span className="-mr-2 flex shrink-0">
              {thumbs && !open && <TasteButtons mealId={meal.id} name={meal.name} onSwap={canSwap ? onSwap : undefined} />}
              <FavoriteMealButton mealId={meal.id} name={meal.name} />
            </span>
          </div>
          <Collapse open={open}>
            {table && <div className="mb-4"><Plates table={table} portion={portion} /></div>}
            <MealDetails key={`${meal.id}-${planned.batchRole}-${table?.count ?? 1}`} table={table} meal={meal} portion={portion} batchRole={planned.batchRole} slotBudgetKcal={slotBudgetKcal} pair={pair} eater={eater} />
            <div className="mt-4"><TasteButtons words mealId={meal.id} name={meal.name} /></div>
          </Collapse>
        </>
      )}
    </Card>
  );
}

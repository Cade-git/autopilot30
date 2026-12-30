"use client";

import { ChevronDown, RefreshCw } from "lucide-react";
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
import { formatKcal, formatMealMacroLine, roundMacro } from "./macroFormat";
import { Plates } from "@/components/household/Plates";
import { tableOn } from "@/components/household/tableOn";
import type { MealTable } from "@/lib/household";
import { MealDetails } from "./MealDetails";
import { TasteButtons } from "./TasteButtons";
import { RecipePlanControl, YourRecipeBadge } from "./RecipePlanControl";
import { SwapMealSheet } from "./SwapMealSheet";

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
    <div className="space-y-3">
      <RecipePlanControl state={state} />
      <SlidingPills
        items={Array.from({ length: WEEK_COUNT }, (_, i) => ({ id: String(i), label: `Week ${i + 1}` }))}
        value={String(week)}
        onChange={(id) => selectWeek(Number(id))}
        layoutId="plan-week-switch"
        ariaLabel="Plan week"
        role="group"
        scroll
        className="w-full"
        itemClassName="min-w-0 flex-1 px-1 text-[12px] sm:flex-none sm:px-3.5 sm:text-sm"
      />
      <SlidingPills
        items={Array.from({ length: to - from + 1 }, (_, i) => {
          const n = from + i;
          return { id: String(n), label: String(n) };
        })}
        value={String(dayNumber)}
        onChange={(id) => setDayNumber(Number(id))}
        layoutId="plan-day-switch"
        ariaLabel={`Days ${from} to ${to}`}
        role="group"
        scroll
        className="w-full"
        itemClassName="min-w-11 px-2 text-[13px] sm:px-3.5 sm:text-sm"
      />

      <Card className="space-y-1">
        <p className="text-sm font-semibold tabular-nums">
          Day {day.dayNumber}
          {dayNumber === currentDay ? " · Today" : dayNumber < currentDay ? " · Past day" : " · Upcoming"}
        </p>
        <p className="text-sm tabular-nums text-muted">
          {formatKcal(macros.calories)} planned · Target {targets.calorieTarget.toLocaleString("en-US")} kcal
        </p>
        <p className="text-sm tabular-nums text-muted">
          {roundMacro(macros.proteinG)}g protein · floor {targets.proteinFloorG} g
        </p>
        {swapDayNote(day, targets.calorieTarget, targets.proteinFloorG) && (
          <p className="text-sm text-muted">{swapDayNote(day, targets.calorieTarget, targets.proteinFloorG)}</p>
        )}
      </Card>

      <ul className="space-y-3">
        {day.meals.map((planned) => (
          <li key={`${day.date}-${planned.slot}`}>
            <PlanMealCard
              planned={planned}
              note={canSwap ? <DislikedMealNote planned={planned} state={state} /> : undefined}
              portion={portions[planned.slot].portion}
              slotBudgetKcal={slotBudget(day, planned.slot, targets.calorieTarget)}
              pair={pairSplit(state.plan, day, planned.slot, (date) => targetsOn(state, date), CALORIE_FLOOR[state.profile.sex])}
              eater={{ dislikes: state.foodDislikes, diet: state.profile.dietPreference }}
              table={tableOn(state, household, day, planned, portions[planned.slot].portion, pairSplit(state.plan, day, planned.slot, (date) => targetsOn(state, date), CALORIE_FLOOR[state.profile.sex])?.savedPortion)}
              canSwap={canSwap && !planned.fastFoodOrderId}
              onSwap={() => swap(planned.slot)}
            />
          </li>
        ))}
      </ul>
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </div>
  );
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
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const scaled = scaleMealMacros(meal, portion);

  return (
    <Card>
      <div className="flex items-start gap-1">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {order ? (
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-inset text-xs font-semibold text-muted">Out</span>
          ) : (
            <Dish meal={meal} className="size-16" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">
              {SLOT_LABEL[planned.slot]}
              {!order && (table ? ` · for ${table.count}` : " · 1 plate")}
            </p>
            {!order && isCustomRecipeId(meal.id) && <p className="mb-1 mt-0.5"><YourRecipeBadge mealId={meal.id} /></p>}
            <h3 className="card-title">{order ? order.chain : meal.name}</h3>
            <p className="mt-1 text-[13px] tabular-nums text-muted">
              {order
                ? `${order.calories} kcal · ${order.proteinG} g protein`
                : `${roundMacro(scaled.calories)} kcal · ${roundMacro(scaled.proteinG)} g protein`}
            </p>
            {!order && <p className="mt-0.5 text-[12px] tabular-nums text-muted">{formatMealMacroLine(scaled)}</p>}
            {!order && planned.batchRole && <p className="mt-2"><BatchPill role={planned.batchRole} table={table} /></p>}
          </div>
        </div>
        {!order && <FavoriteMealButton mealId={meal.id} name={meal.name} />}
      </div>
      {note}
      {!order && (
        <>
          <div className="mt-1 flex items-center justify-between gap-2">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 text-[15px] font-semibold text-action">
              {open ? "Hide recipe" : "How to make it"}
              <ChevronDown size={18} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {!open && <TasteButtons mealId={meal.id} name={meal.name} onSwap={canSwap ? onSwap : undefined} />}
          </div>
          <Collapse open={open}>
            {table && <div className="mb-4"><Plates table={table} portion={portion} /></div>}
            <MealDetails key={`${meal.id}-${planned.batchRole}-${table?.count ?? 1}`} table={table} meal={meal} portion={portion} batchRole={planned.batchRole} slotBudgetKcal={slotBudgetKcal} pair={pair} eater={eater} />
            <div className="mt-4"><TasteButtons words mealId={meal.id} name={meal.name} /></div>
          </Collapse>
          {canSwap && (
            <Button variant="neutral" size="md" className="mt-2 w-full" onClick={onSwap}>
              <RefreshCw size={16} aria-hidden /> Swap Meal
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

"use client";

import { Check, ChevronDown, RefreshCw, Store } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Plates } from "@/components/household/Plates";
import { Dish } from "@/components/meals/Dish";
import { BatchPill } from "@/components/meals/BatchPill";
import { FavoriteMealButton } from "@/components/meals/FavoriteMealButton";
import { MealDetails } from "@/components/meals/MealDetails";
import { TasteButtons } from "@/components/meals/TasteButtons";
import { YourRecipeBadge } from "@/components/meals/RecipePlanControl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { Collapse } from "@/components/ui/Collapse";
import { spring } from "@/components/ui/springs";
import { getFastFood } from "@/lib/data/fastFood";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { timeToMake } from "@/lib/mealTime";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import type { PairSplit } from "@/lib/batch";
import type { MealTable } from "@/lib/household";
import type { Eater } from "@/lib/portionCues";
import type { SlotPortion } from "@/lib/portions";
import type { PlannedMeal } from "@/lib/types";

interface Props {
  planned: PlannedMeal;
  size: SlotPortion;
  /** Calories this meal is meant to supply today. */
  slotBudgetKcal?: number;
  /** For a dinner that is tomorrow's lunch too. */
  pair?: PairSplit;
  eater: Eater;
  /** Left out for a day that is over. */
  onSwap?: () => void;
  onToggleEaten: () => void;
  onSomethingElse: () => void;
  onUsePlanned: () => void;
  /** Everybody who eats this meal. */
  table?: MealTable | null;
  /** Shown under the meal, above the buttons. */
  note?: ReactNode;
}

/** Focus comes here when the meal before it is done. */
export const MEAL_HEADING_ID = "meal-now";

/** The meal to act on now: one big action, two quiet ones. */
export function MealCard({ planned, size, slotBudgetKcal, pair, eater, onSwap, onToggleEaten, onSomethingElse, onUsePlanned, note, table }: Props) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;

  return (
    <Card className="!p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted">
          <span className="text-ink">{SLOT_LABEL[planned.slot]}</span> · {order ? "eating out" : table ? (table.cook ? `${table.cook} cooks for ${table.count}` : `cook for ${table.count}`) : "1 plate"}
        </p>
        <span className="flex items-center gap-1">
          {!order && <YourRecipeBadge mealId={meal.id} />}
          {!order && <FavoriteMealButton mealId={meal.id} name={meal.name} />}
        </span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {order ? (
          <motion.div
            key={order.id}
            initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
            transition={spring}
            className="mt-2"
          >
            <h3 id={MEAL_HEADING_ID} tabIndex={-1} className="font-serif text-2xl font-medium tracking-[-0.035em] outline-none">{order.chain}</h3>
            <p className="mt-1 text-[17px] leading-snug">{order.order}</p>
            <p className="mt-2 text-sm tabular-nums text-muted">approx. {order.calories} kcal · {order.proteinG} g protein</p>
            {order.tip && <p className="mt-1 text-sm text-action">Tip: {order.tip}</p>}
            {size.shortfallKcal >= 100 && (
              <p className="mt-3 rounded-control bg-inset p-3 text-sm text-muted">
                This is about {Math.round(size.shortfallKcal / 10) * 10} kcal lighter than your planned {SLOT_LABEL[planned.slot].toLowerCase()}.
                Add a snack to stay on plan.
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key={meal.id}
            initial={reduce ? false : { opacity: 0, rotate: -4, scale: 0.96 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, rotate: 4, scale: 0.96 }}
            transition={spring}
          >
            <div className="mt-3 flex items-center gap-4">
              <Dish meal={meal} className="size-28 sm:size-36" priority />
              <div className="min-w-0">
                <h3 id={MEAL_HEADING_ID} tabIndex={-1} className="text-balance break-words font-serif text-[22px] font-medium leading-[1.12] tracking-[-0.035em] outline-none sm:text-[28px]">{meal.name}</h3>
                <p className="mt-2 text-sm leading-relaxed tabular-nums text-muted">
                  {timeToMake(meal)}
                  <br />
                  {Math.round(meal.calories * size.portion)} kcal · {Math.round(meal.proteinG * size.portion)} g protein
                </p>
              </div>
            </div>
            {planned.batchRole && <p className="mb-1 mt-3"><BatchPill role={planned.batchRole} table={table} /></p>}
            {table && <Plates table={table} portion={size.portion} />}
            <div className="mt-1 flex items-center justify-between gap-2">
              <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 text-[15px] font-semibold text-action">
                {open ? "Hide recipe" : "How to make it"}
                <ChevronDown size={18} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {!open && <TasteButtons mealId={meal.id} name={meal.name} onSwap={onSwap} />}
            </div>
            <Collapse open={open}>
              <div className="mb-4"><MealDetails key={`${planned.batchRole ?? "single"}-${table?.count ?? 1}`} table={table} meal={meal} portion={size.portion} batchRole={planned.batchRole} slotBudgetKcal={slotBudgetKcal} pair={pair} eater={eater} /></div>
              <div className="mb-4"><TasteButtons words mealId={meal.id} name={meal.name} /></div>
            </Collapse>
          </motion.div>
        )}
      </AnimatePresence>
      {note && <div className="mb-4">{note}</div>}
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-2 ${order ? "mt-4" : ""}`}>
        <Button variant={planned.eaten ? "outline" : "primary"} aria-pressed={planned.eaten} onClick={onToggleEaten}>
          <Check size={20} strokeWidth={2.75} aria-hidden /> {planned.eaten ? "Eaten" : "Mark Eaten"}
        </Button>
        {order ? (
          <Button variant="neutral" size="md" onClick={onUsePlanned}>My planned meal</Button>
        ) : (
          onSwap && <Button variant="neutral" size="md" onClick={onSwap}><RefreshCw size={16} aria-hidden /> Swap Meal</Button>
        )}
        <button type="button" onClick={onSomethingElse} className="min-h-11 rounded-full px-4 text-sm font-semibold text-muted">{order ? "Change it" : "I ate something else"}</button>
      </div>
    </Card>
  );
}

/** Every other meal of the day, one line each. */
export function MealRow({ planned, onOpen, onToggleEaten, note, table }: { table?: MealTable | null; planned: PlannedMeal; onOpen: () => void; onToggleEaten: () => void; note?: ReactNode }) {
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const name = order ? order.chain : meal.name;
  return (
    <li className="flex items-center gap-1">
      <button type="button" onClick={onOpen} className="flex min-h-[76px] min-w-0 flex-1 items-center gap-3.5 py-2 text-left">
        {order ? (
          <span className="grid size-14 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted"><Store size={22} aria-hidden /></span>
        ) : (
          <Dish meal={meal} className="size-14" />
        )}
        <span className={`min-w-0 ${planned.eaten ? "text-muted" : ""}`}>
          <span className="block text-sm text-muted">{SLOT_LABEL[planned.slot]}{table && <> · {table.cook ? `${table.cook} cooks` : `for ${table.count}`}</>}{!order && isCustomRecipeId(meal.id) && <> · <span className="font-medium text-link">Your recipe</span></>}</span>
          <span className="block font-semibold leading-snug tracking-[-0.015em]">{name}</span>
          {!order && planned.batchRole && <span className="mt-1 block"><BatchPill role={planned.batchRole} table={table} /></span>}
          {note}
        </span>
      </button>
      {!order && <FavoriteMealButton mealId={meal.id} name={meal.name} />}
      <button type="button" aria-pressed={planned.eaten} aria-label={`${name} eaten`} onClick={onToggleEaten} className="-mr-2 grid size-12 shrink-0 place-items-center">
        <CheckCircle done={planned.eaten} />
      </button>
    </li>
  );
}

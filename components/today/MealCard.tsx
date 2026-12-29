"use client";

import { Check, RefreshCw, Store } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Dish } from "@/components/meals/Dish";
import { FavoriteMealButton } from "@/components/meals/FavoriteMealButton";
import { MealDetails } from "@/components/meals/MealDetails";
import { YourRecipeBadge } from "@/components/meals/RecipePlanControl";
import { RecipeSheet } from "@/components/meals/RecipeSheet";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { softSpring } from "@/components/ui/springs";
import { getFastFood } from "@/lib/data/fastFood";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import { formatPortion } from "@/lib/portions";
import type { SlotPortion } from "@/lib/portions";
import type { PlannedMeal } from "@/lib/types";

interface Props {
  planned: PlannedMeal;
  size: SlotPortion;
  onSwap: () => void;
  onToggleEaten: () => void;
  onEatingOut: () => void;
  onUsePlanned: () => void;
  /** Shown under the meal, above the buttons. */
  note?: ReactNode;
}

/** The meal to act on now: one big action, two quiet ones. */
export function MealCard({ planned, size, onSwap, onToggleEaten, onEatingOut, onUsePlanned, note }: Props) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;

  return (
    <Card className="!p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted">
          <span className="rounded-full bg-pale px-2 py-0.5 text-[12px] font-semibold text-action">{SLOT_LABEL[planned.slot]}</span>
          {" · "}
          {order ? "eating out" : formatPortion(size.portion, meal.servingScale)}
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
            initial={reduce ? false : { opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
            transition={softSpring}
            className="mt-2"
          >
            <h3 className="font-serif text-2xl font-medium tracking-[-0.035em]">{order.chain}</h3>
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
            initial={reduce ? false : { opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
            transition={softSpring}
          >
            <div className="mt-4 flex flex-col gap-4 min-[360px]:flex-row min-[360px]:items-center">
              <Dish meal={meal} className="size-[120px] rounded-[20px] sm:size-36" priority />
              <div className="min-w-0">
                <h3 className="text-balance font-serif text-[24px] font-medium leading-[1.2] tracking-[-0.035em] sm:text-[28px]">{meal.name}</h3>
                <p className="mt-2 text-sm leading-relaxed tabular-nums text-muted">
                  {meal.prepMinutes} min to make
                  <br />
                  {Math.round(meal.calories * size.portion)} kcal · {Math.round(meal.proteinG * size.portion)} g protein
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(true)} className="mt-1 flex min-h-11 items-center gap-1 text-[15px] font-semibold text-action">
              How to make it
            </button>
            {open && (
              <RecipeSheet
                meal={meal}
                portion={size.portion}
                actionLabel={planned.eaten ? "Eaten" : "Mark Eaten"}
                onAction={() => {
                  onToggleEaten();
                  setOpen(false);
                }}
                onClose={() => setOpen(false)}
              >
                <MealDetails meal={meal} portion={size.portion} />
              </RecipeSheet>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {note && <div className="mb-4">{note}</div>}
      <div className={`grid grid-cols-2 gap-2 ${order ? "mt-4" : ""}`}>
        <Button className="col-span-2" variant={planned.eaten ? "outline" : "primary"} aria-pressed={planned.eaten} onClick={onToggleEaten}>
          <Check size={20} strokeWidth={2.75} aria-hidden /> {planned.eaten ? "Eaten" : "Mark Eaten"}
        </Button>
        {order ? (
          <Button variant="neutral" size="md" className="whitespace-nowrap px-2 text-[13px] sm:px-4 sm:text-sm" onClick={onUsePlanned}>My planned meal</Button>
        ) : (
          <Button variant="neutral" size="md" className="whitespace-nowrap px-2 text-[13px] sm:px-4 sm:text-sm" onClick={onSwap}><RefreshCw size={16} strokeWidth={1.75} aria-hidden /> Swap Meal</Button>
        )}
        <Button variant="neutral" size="md" className="whitespace-nowrap px-2 text-[13px] sm:px-4 sm:text-sm" onClick={onEatingOut}><Store size={16} strokeWidth={1.75} aria-hidden /> {order ? "Change order" : "Eating out?"}</Button>
      </div>
    </Card>
  );
}

/** Every other meal of the day, one line each. */
export function MealRow({ planned, onOpen, onToggleEaten, note }: { planned: PlannedMeal; onOpen: () => void; onToggleEaten: () => void; note?: ReactNode }) {
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const name = order ? order.chain : meal.name;
  return (
    <li className="flex items-center gap-1">
      <button type="button" onClick={onOpen} className="press-card flex min-h-[76px] min-w-0 flex-1 items-center gap-3.5 text-left">
        {order ? (
          <span className="grid size-14 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted"><Store size={22} strokeWidth={1.75} aria-hidden /></span>
        ) : (
          <Dish meal={meal} className="size-14" priority />
        )}
        <span className={`min-w-0 ${planned.eaten ? "text-muted" : ""}`}>
          <span className="block text-sm text-muted">{SLOT_LABEL[planned.slot]}{!order && isCustomRecipeId(meal.id) && <> · <span className="font-medium text-link">Your recipe</span></>}</span>
          <span className="flex items-center gap-1.5 font-semibold leading-snug tracking-[-0.015em]">
            {planned.eaten && <Check size={14} strokeWidth={2.75} className="text-action" aria-hidden />}
            {name}
          </span>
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

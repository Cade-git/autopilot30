"use client";

import { Check, ChevronDown, RefreshCw } from "lucide-react";
import { useState } from "react";
import { MealDetails } from "@/components/meals/MealDetails";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MealTags } from "@/components/ui/Pill";
import { getFastFood } from "@/lib/data/fastFood";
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
}

export function MealCard({ planned, size, onSwap, onToggleEaten, onEatingOut, onUsePlanned }: Props) {
  const [open, setOpen] = useState(false);
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const link = "min-h-11 w-full text-sm text-muted underline decoration-slate-300 underline-offset-4";

  return (
    <Card className="!pb-1">
      {order ? (
        <div key={order.id} className="animate-fade">
          <p className="text-xs font-medium text-muted">{SLOT_LABEL[planned.slot]} · eating out</p>
          <h3 className="card-title mt-0.5">{order.chain}</h3>
          <p className="mt-1 text-[15px] leading-snug">{order.order}</p>
          <p className="mt-2 text-sm text-muted">approx. {order.calories} kcal · {order.proteinG} g protein</p>
          {order.tip && <p className="mt-1 text-sm text-emerald-700">Tip: {order.tip}</p>}
          {size.shortfallKcal >= 100 && (
            <p className="mt-2 rounded-control bg-slate-100 p-3 text-sm text-slate-600">
              This is about {Math.round(size.shortfallKcal / 10) * 10} kcal lighter than your planned {SLOT_LABEL[planned.slot].toLowerCase()}.
              Add a snack to stay on plan.
            </p>
          )}
        </div>
      ) : (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 text-left">
            <span key={meal.id} className="flex min-w-0 flex-1 animate-fade items-start gap-3">
              <span className="text-3xl leading-none" aria-hidden>{meal.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-muted">{SLOT_LABEL[planned.slot]} · {formatPortion(size.portion)}</span>
                <span className="card-title mt-0.5 block">{meal.name}</span>
                <span className="mb-2 mt-1 block text-sm text-muted">
                  {meal.prepMinutes} min · {Math.round(meal.calories * size.portion)} kcal · {Math.round(meal.proteinG * size.portion)} g protein
                </span>
                <MealTags tags={meal.tags} />
              </span>
            </span>
            <ChevronDown size={20} className={`mt-1 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {open && <div className="mt-3"><MealDetails meal={meal} portion={size.portion} /></div>}
        </>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {order ? (
          <Button variant="neutral" size="md" onClick={onEatingOut}>Change order</Button>
        ) : (
          <Button variant="neutral" size="md" onClick={onSwap}><RefreshCw size={16} aria-hidden /> Swap Meal</Button>
        )}
        <Button variant={planned.eaten ? "primary" : "outline"} size="md" aria-pressed={planned.eaten} onClick={onToggleEaten}>
          {planned.eaten && <Check size={16} strokeWidth={3} className="animate-pop" aria-hidden />}
          {planned.eaten ? "Eaten" : "Mark Eaten"}
        </Button>
      </div>
      <button type="button" className={link} onClick={order ? onUsePlanned : onEatingOut}>
        {order ? "Go back to my planned meal" : "Eating out? Use a fast-food order"}
      </button>
    </Card>
  );
}

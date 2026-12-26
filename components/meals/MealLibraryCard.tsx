"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MealTags, Pill } from "@/components/ui/Pill";
import { SLOT_LABEL } from "@/lib/plan";
import type { Meal } from "@/lib/types";
import { Dish } from "./Dish";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { MealDetails } from "./MealDetails";

export function MealLibraryCard({ meal, fitsDiet, onUse, priority = false }: { meal: Meal; fitsDiet: boolean; onUse: () => void; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="self-start">
      <div className="flex items-start gap-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <Dish meal={meal} className="size-20" priority={priority} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">{SLOT_LABEL[meal.slot]}</span>
            <span className="card-title block">{meal.name}</span>
            <span className="mb-2 mt-1 block text-[13px] text-muted">
              {meal.prepMinutes} min to make
              <br />
              approx. {meal.calories} kcal, {meal.proteinG}&nbsp;g protein
            </span>
            <MealTags tags={meal.tags} />
            {!fitsDiet && <span className="mt-1.5 block"><Pill tone="amber">Outside your food preference</Pill></span>}
          </span>
          <ChevronDown size={20} className={`mt-1 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <FavoriteMealButton mealId={meal.id} name={meal.name} />
      </div>
      {open && (
        <div className="mt-3 space-y-4">
          <MealDetails meal={meal} />
          <Button size="md" className="w-full" onClick={onUse}>Use for today</Button>
        </div>
      )}
    </Card>
  );
}

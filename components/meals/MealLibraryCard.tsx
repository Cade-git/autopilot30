"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { MealTags, Pill } from "@/components/ui/Pill";
import { SLOT_LABEL } from "@/lib/plan";
import type { Meal } from "@/lib/types";
import { Dish } from "./Dish";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { MealDetails } from "./MealDetails";
import { RecipeSheet } from "./RecipeSheet";

export function MealLibraryCard({ meal, fitsDiet, onUse, priority = false }: { meal: Meal; fitsDiet: boolean; onUse: () => void; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="self-start rounded-card p-3">
      <div className="flex items-start gap-1">
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 min-w-0 flex-1 items-start gap-3 text-left">
          <Dish meal={meal} className="size-[72px]" priority={priority} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">{SLOT_LABEL[meal.slot]}</span>
            <span className="card-title block">{meal.name}</span>
            <span className="mt-1 block truncate text-[13px] leading-snug tabular-nums text-muted">
              {meal.prepMinutes} min · {meal.calories} kcal · {meal.proteinG} g protein
            </span>
          </span>
        </button>
        <FavoriteMealButton mealId={meal.id} name={meal.name} />
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
        <MealTags tags={meal.tags} />
        {!fitsDiet && <Pill tone="amber">Outside your food preference</Pill>}
      </div>
      <button type="button" onClick={() => setOpen(true)} className="mt-1 flex min-h-11 items-center text-[15px] font-semibold text-action">
        How to make it
      </button>
      {open && (
        <RecipeSheet
          meal={meal}
          actionLabel="Use for today"
          onAction={() => {
            onUse();
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        >
          <MealDetails meal={meal} />
        </RecipeSheet>
      )}
    </Card>
  );
}

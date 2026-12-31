"use client";

import { memo } from "react";
import { Card } from "@/components/ui/Card";
import { MealTags, Pill } from "@/components/ui/Pill";
import { shortTime } from "@/lib/mealTime";
import { SLOT_LABEL } from "@/lib/plan";
import type { Meal } from "@/lib/types";
import { Dish } from "./Dish";
import { FavoriteMealButton } from "./FavoriteMealButton";

/** One meal of the library: the photo first, and a tap opens the whole recipe in a sheet. */
export const MealLibraryCard = memo(function MealLibraryCard({ meal, fitsDiet, onOpen, priority = false }: { meal: Meal; fitsDiet: boolean; onOpen: (mealId: string) => void; priority?: boolean }) {
  return (
    <Card className="library-card flex h-full flex-col p-3">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => onOpen(meal.id)}
        className="flex min-h-11 w-full min-w-0 items-start gap-3 rounded-inner text-left transition-transform duration-press active:scale-[0.978]"
      >
        <Dish meal={meal} className="size-20 !rounded-inner min-[360px]:size-24" priority={priority} decorative />
        <span className="min-w-0 flex-1 pt-0.5">
          <span className="block text-micro text-muted">{SLOT_LABEL[meal.slot]}</span>
          <span className="card-title mt-0.5 block break-words font-serif">{meal.name}</span>
          <span className="mt-1 block text-caption tabular-nums text-muted">
            {shortTime(meal)} · {meal.calories} kcal
            <span className="block">{meal.proteinG} g protein</span>
          </span>
        </span>
      </button>
      <div className="mt-auto flex min-h-11 items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <MealTags tags={meal.tags} />
          {!fitsDiet && <Pill tone="amber">Outside your food preference</Pill>}
        </div>
        <FavoriteMealButton mealId={meal.id} name={meal.name} />
      </div>
    </Card>
  );
});

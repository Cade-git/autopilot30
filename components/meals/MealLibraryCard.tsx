"use client";

import { memo } from "react";
import { Card } from "@/components/ui/Card";
import { MealTags, Pill } from "@/components/ui/Pill";
import { shortTime } from "@/lib/mealTime";
import { SLOT_LABEL } from "@/lib/plan";
import type { Meal } from "@/lib/types";
import { Dish } from "./Dish";
import { DotLine } from "./DotLine";
import { FavoriteMealButton } from "./FavoriteMealButton";

/** One meal of the library: the photo first, and a tap opens the whole recipe in a sheet. The heart sits over the top corner, beside the meal's slot. */
export const MealLibraryCard = memo(function MealLibraryCard({ meal, fitsDiet, onOpen, priority = false }: { meal: Meal; fitsDiet: boolean; onOpen: (mealId: string) => void; priority?: boolean }) {
  return (
    <Card className="library-card relative h-full p-3">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => onOpen(meal.id)}
        className="flex min-h-11 w-full min-w-0 items-start gap-3 rounded-inner text-left transition-transform duration-press active:scale-[0.978]"
      >
        <Dish meal={meal} className="size-20 !rounded-inner min-[360px]:size-24" priority={priority} decorative />
        <span className="min-w-0 flex-1 pt-0.5">
          {/* Room on the first line for the heart, which is drawn over this corner. */}
          <span className="block pr-9 text-micro text-muted">{SLOT_LABEL[meal.slot]}</span>
          <span className="card-title mt-0.5 block break-words font-serif">{meal.name}</span>
          <DotLine className="mt-1 text-caption tabular-nums text-muted" items={[shortTime(meal), `${meal.calories} kcal`, `${meal.proteinG} g protein`]} />
          {(meal.tags.length > 0 || !fitsDiet) && (
            <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
              <MealTags tags={meal.tags} />
              {!fitsDiet && <Pill tone="amber">Outside your food preference</Pill>}
            </span>
          )}
        </span>
      </button>
      <span className="absolute right-0 top-0"><FavoriteMealButton mealId={meal.id} name={meal.name} /></span>
    </Card>
  );
});

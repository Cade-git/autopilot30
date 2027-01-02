"use client";

import { Button } from "@/components/ui/Button";
import { MealTags, Pill } from "@/components/ui/Pill";
import { Sheet } from "@/components/ui/Sheet";
import { shortTime } from "@/lib/mealTime";
import { SLOT_LABEL } from "@/lib/plan";
import type { Eater } from "@/lib/portionCues";
import type { Meal } from "@/lib/types";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { MealDetails } from "./MealDetails";
import { TasteButtons } from "./TasteButtons";

/**
 * A library meal, whole: photo, portions, ingredients and steps, with "Use for today" always in reach under them.
 * The list behind it stays where it was.
 */
export function MealSheet({ meal, fitsDiet, eater, onUse, onClose }: { meal: Meal; fitsDiet: boolean; eater: Eater; onUse: (mealId: string) => void; onClose: () => void }) {
  return (
    <Sheet
      title={meal.name}
      onClose={onClose}
      footer={
        // The answer is a toast with Undo, and an open sheet would cover it, so the sheet closes first.
        <Button onClick={() => { onClose(); onUse(meal.id); }}>Use for today</Button>
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-caption tabular-nums text-muted">
          {SLOT_LABEL[meal.slot]} · {shortTime(meal)} · {meal.calories} kcal · {meal.proteinG} g protein
        </p>
        <span className="-mr-2 shrink-0"><FavoriteMealButton mealId={meal.id} name={meal.name} /></span>
      </div>
      {(meal.tags.length > 0 || !fitsDiet) && (
        <div className="mb-3 flex min-w-0 flex-wrap items-center gap-1.5">
          <MealTags tags={meal.tags} />
          {!fitsDiet && <Pill tone="amber">Outside your food preference</Pill>}
        </div>
      )}
      <MealDetails meal={meal} eater={eater} hero heading="h3" />
      <div className="mt-4"><TasteButtons words inSheet mealId={meal.id} name={meal.name} /></div>
    </Sheet>
  );
}

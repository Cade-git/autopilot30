"use client";

import { ChevronDown } from "lucide-react";
import { memo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { MealTags, Pill } from "@/components/ui/Pill";
import { shortTime } from "@/lib/mealTime";
import { SLOT_LABEL } from "@/lib/plan";
import type { Eater } from "@/lib/portionCues";
import type { Meal } from "@/lib/types";
import { Dish } from "./Dish";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { MealDetails } from "./MealDetails";
import { TasteButtons } from "./TasteButtons";

export const MealLibraryCard = memo(function MealLibraryCard({ meal, fitsDiet, eater, onUse, priority = false }: { meal: Meal; fitsDiet: boolean; eater: Eater; onUse: (mealId: string) => void; priority?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="library-card self-start rounded-[22px] p-3">
      <div className="flex items-start gap-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 min-w-0 flex-1 items-start gap-3 text-left">
          <Dish meal={meal} className="size-16" priority={priority} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">{SLOT_LABEL[meal.slot]}</span>
            <span className="card-title block">{meal.name}</span>
            <span className="mt-1 block text-[13px] leading-snug tabular-nums text-muted">
              {shortTime(meal)} · {meal.calories} kcal
              <span className="block">{meal.proteinG} g protein</span>
            </span>
          </span>
          <ChevronDown size={20} className={`mt-1 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <FavoriteMealButton mealId={meal.id} name={meal.name} />
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
        <MealTags tags={meal.tags} />
        {!fitsDiet && <Pill tone="amber">Outside your food preference</Pill>}
      </div>
      <Collapse open={open}>
        <div className="mt-3 space-y-4">
          <MealDetails meal={meal} eater={eater} />
          <TasteButtons words mealId={meal.id} name={meal.name} />
          <Button size="md" className="w-full" onClick={() => onUse(meal.id)}>Use for today</Button>
        </div>
      </Collapse>
    </Card>
  );
});

"use client";

import { X } from "lucide-react";
import { scaleMealMacros } from "@/lib/logic";
import { SLOT_LABEL } from "@/lib/plan";
import type { Meal } from "@/lib/types";
import { formatPortion } from "@/lib/portions";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { ReactNode } from "react";
import { Dish } from "./Dish";
import { roundMacro } from "./macroFormat";

export function RecipeSheet({
  meal,
  portion = 1,
  actionLabel,
  onAction,
  onClose,
  children,
}: {
  meal: Meal;
  portion?: number;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const macros = scaleMealMacros(meal, portion);
  return (
    <Sheet title={meal.name} onClose={onClose} hideHeader>
      <div className="relative">
        <div className="relative h-[200px] overflow-hidden rounded-t-sheet bg-inset">
          <Dish meal={meal} className="!rounded-none size-full" priority />
          <div className="absolute inset-x-0 top-2 mx-auto h-[5px] w-9 rounded-full bg-line" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="glass-nav absolute right-3 top-3 grid size-11 place-items-center text-ink"
          >
            <X size={22} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <div className="space-y-4 px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-5">
          <div>
            <p className="inline-flex rounded-full bg-pale px-2 py-0.5 text-[12px] font-semibold text-action">{SLOT_LABEL[meal.slot]}</p>
            <h2 className="mt-2 font-serif text-[26px] font-medium tracking-[-0.035em]">{meal.name}</h2>
            <p className="mt-1 text-[14px] tabular-nums text-muted">
              {meal.prepMinutes} min · {roundMacro(macros.calories)} kcal · {roundMacro(macros.proteinG)} g protein · {formatPortion(portion)}
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[
              ["kcal", roundMacro(macros.calories)],
              ["Protein", `${roundMacro(macros.proteinG)}g`],
              ["Carbs", `${roundMacro(macros.carbs)}g`],
              ["Fat", `${roundMacro(macros.fat)}g`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-control bg-inset px-2 py-2 text-center">
                <p className="text-[17px] font-semibold tabular-nums">{value}</p>
                <p className="text-[12px] text-muted">{label}</p>
              </div>
            ))}
          </div>
          {children}
          {actionLabel && onAction && (
            <Button className="min-h-[52px]" onClick={onAction}>{actionLabel}</Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

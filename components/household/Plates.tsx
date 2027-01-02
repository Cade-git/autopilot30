"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { Collapse } from "@/components/ui/Collapse";
import type { MealTable } from "@/lib/household";
import { timeToMake } from "@/lib/mealTime";
import { formatScaleFreeQty } from "@/lib/portionCues";
import { formatPortion } from "@/lib/portions";
import type { Meal } from "@/lib/types";

/** Who gets how much of tonight's dish, and what to make for whoever can't eat it. */
export function Plates({ table, portion }: { table: MealTable; portion: number }) {
  const line = "flex items-center justify-between gap-3 py-2 text-body-sm";
  return (
    <section aria-label="Everyone's plate" className="mt-3 rounded-inner bg-pale px-4 py-1.5">
      <ul className="divide-y divide-line">
        <li className={line}><span className="font-semibold">Your plate</span><span className="shrink-0 tabular-nums">{formatPortion(portion)}</span></li>
        {table.plates.map((p) => (
          <li key={p.id}>
            <div className={line}>
              <span className="min-w-0 truncate font-semibold">{p.name}{!p.meal && <>&apos;s plate</>}</span>
              <span className="shrink-0 tabular-nums">{p.meal ? (table.cook ? "something else" : p.own ? "their own meal" : "side swap") : formatPortion(p.portion)}</span>
            </div>
            {p.meal && <SideSwap meal={p.meal} portion={p.portion} name={p.name} why={p.why} own={!!p.own} cook={table.cook} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SideSwap({ meal, portion, name, why, own, cook }: { cook?: string; meal: Meal; portion: number; name: string; why?: string; own: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pb-2">
      <div className="flex items-center gap-3">
        <Dish meal={meal} className="size-11" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold leading-snug">{meal.name}</p>
          <p className="text-muted">{cook ? "Instead of tonight's dish." : own ? `From ${name}'s own plan. Not on your list.` : `${why ? `For ${name}, because ${why}. ` : ""}${timeToMake(meal)}.`}</p>
        </div>
      </div>
      {!own && (<>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-action">
          {open ? "Hide side swap recipe" : "How to make the side swap"}
          <ChevronDown size={16} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <Collapse open={open}><SimpleRecipe meal={meal} portion={portion} /></Collapse>
      </>)}
    </div>
  );
}

/** Ingredients and steps for a set number of servings, without anybody's numbers. */
export function SimpleRecipe({ meal, portion }: { meal: Meal; portion: number }) {
  return (
    <div className="space-y-3 pb-2 text-body-sm">
      <ul className="divide-y divide-line">
        {meal.ingredients.map((i, n) => (
          <li key={n} className="flex justify-between gap-4 py-1.5">
            <span className="min-w-0">{i.name}</span>
            <span className="max-w-[56%] shrink-0 text-right tabular-nums text-muted">{formatScaleFreeQty(i, i.qty * portion)}</span>
          </li>
        ))}
      </ul>
      <ol className="list-decimal space-y-1 pl-5 marker:text-muted">{meal.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
    </div>
  );
}

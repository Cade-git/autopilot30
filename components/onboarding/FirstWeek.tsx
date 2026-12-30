"use client";

import { Check, Minus } from "lucide-react";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { weekHits } from "@/lib/logic/firstWeek";
import { computeDayMacros } from "@/lib/logic/macros";
import { shortTime } from "@/lib/mealTime";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import type { DailyPlan, Targets } from "@/lib/types";

const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });

/** The first seven days, one tap each, with what every day adds up to. */
export function FirstWeek({ plan, targets, size = 1 }: { plan: DailyPlan[]; targets: Targets; size?: number }) {
  const week = plan.slice(0, 7);
  const [picked, setPicked] = useState("1");
  const day = week.find((d) => String(d.dayNumber) === picked) ?? week[0];
  const portions = dayPortions(day, targets.calorieTarget);
  const macros = computeDayMacros(day, targets.calorieTarget);
  const { days, calories, protein } = weekHits(week, targets);
  const checks = [
    { met: calories === days, text: calories === days ? "Every day reaches your calories" : `${calories} of ${days} days reach your calories` },
    { met: protein === days, text: protein === days ? `Every day has at least ${targets.proteinFloorG} g protein` : `${protein} of ${days} days have at least ${targets.proteinFloorG} g protein` },
  ];
  return (
    <section aria-label="Your first week" className="mt-6">
      <ul className="space-y-1.5">
        {checks.map(({ met, text }) => (
          <li key={text} className="flex items-start gap-2 text-[15px]">{met ? <Check size={18} strokeWidth={2.75} className="mt-0.5 shrink-0 text-action" aria-hidden /> : <Minus size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />}{text}</li>
        ))}
      </ul>
      <SlidingPills
        items={week.map((d) => ({ id: String(d.dayNumber), label: weekday(d.date) }))}
        value={String(day.dayNumber)}
        onChange={setPicked}
        layoutId="first-week-day"
        ariaLabel="Day of your first week"
        role="group"
        scroll
        className="mt-5 w-full"
        itemClassName="min-w-11 flex-1 px-1 text-[13px]"
      />
      <div className="mb-3 mt-4 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="card-title">Day {day.dayNumber} meals</h2>
        <p className="text-sm tabular-nums text-muted">{Math.round(macros.calories).toLocaleString("en-US")} kcal, {Math.round(macros.proteinG)} g protein</p>
      </div>
      <div className="space-y-2">
        {day.meals.map((pm) => {
          const meal = getMeal(pm.mealId);
          return (
            <Card key={pm.slot} className="flex items-center gap-3 !p-3">
              <Dish meal={meal} className="size-14" />
              <div className="min-w-0">
                <p className="text-xs text-muted">{SLOT_LABEL[pm.slot]} · {shortTime(meal)} · {pm.slot === "dinner" && size > 1 ? `for ${size}` : "1 plate"}</p>
                <p className="font-semibold leading-snug">{meal.name}</p>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

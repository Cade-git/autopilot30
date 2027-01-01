"use client";

import { Check, Minus } from "lucide-react";
import { motion } from "@/components/ui/motion";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { softSpring } from "@/components/ui/springs";
import { weekHits } from "@/lib/logic/firstWeek";
import { computeDayMacros } from "@/lib/logic/macros";
import { shortTime } from "@/lib/mealTime";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import type { DailyPlan, PlannedMeal, Targets } from "@/lib/types";

const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" });

/** One meal of the plan: the photo first, then when it is and what it is. `rise` is its place in the first play, or null. `size`: how many eat dinner. */
export function PlanMealRow({ planned, rise = null, size = 1 }: { planned: PlannedMeal; rise?: number | null; size?: number }) {
  const meal = getMeal(planned.mealId);
  return (
    <motion.div
      // The first meal is already half there in the first frame, so no empty space shows between the days and the totals.
      initial={rise === null ? false : { opacity: rise === 0 ? 0.5 : 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={rise === null ? { duration: 0 } : { ...softSpring, delay: rise * 0.06 }}
    >
      <Card className="flex items-center gap-3.5 !p-2.5">
        <Dish meal={meal} priority className="size-16 !rounded-control min-[360px]:size-20 md:size-24" />
        <div className="min-w-0">
          <p className="text-caption text-muted">{SLOT_LABEL[planned.slot]} · {shortTime(meal)} · {planned.slot === "dinner" && size > 1 ? `for ${size}` : "1 plate"}</p>
          <p className="text-base font-semibold leading-snug min-[360px]:text-callout">{meal.name}</p>
        </div>
      </Card>
    </motion.div>
  );
}

/** The first seven days, one tap each: the day's meals first, then what every day adds up to. */
export function FirstWeek({ plan, targets, animate = false, size = 1 }: { plan: DailyPlan[]; targets: Targets; animate?: boolean; size?: number }) {
  const week = plan.slice(0, 7);
  const [picked, setPicked] = useState("1");
  const day = week.find((d) => String(d.dayNumber) === picked) ?? week[0];
  const macros = computeDayMacros(day, targets.calorieTarget);
  const { days, calories, protein } = weekHits(week, targets);
  const checks = [
    { met: calories === days, text: calories === days ? "Every day reaches your calories" : `${calories} of ${days} days reach your calories` },
    { met: protein === days, text: protein === days ? `Every day has at least ${targets.proteinFloorG} g protein` : `${protein} of ${days} days have at least ${targets.proteinFloorG} g protein` },
  ];
  return (
    <section aria-label="Your first week" className="mt-4 min-[380px]:mt-5 md:mt-6">
      <SlidingPills
        items={week.map((d) => ({ id: String(d.dayNumber), label: weekday(d.date) }))}
        value={String(day.dayNumber)}
        onChange={setPicked}
        layoutId="first-week-day"
        ariaLabel="Day of your first week"
        role="group"
        scroll
        // Seven 44px days need 308px. On the narrowest phones the bar keeps to the column and slides sideways for the last day.
        className="w-full max-[359px]:p-0.5"
        itemClassName="min-w-11 flex-1 px-1 text-caption"
      />
      <div className="mb-2.5 mt-4 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="card-title">Day {day.dayNumber} meals</h2>
        <p className="text-caption tabular-nums text-muted">{Math.round(macros.calories).toLocaleString("en-US")} kcal, {Math.round(macros.proteinG)} g protein</p>
      </div>
      <div className="space-y-2">
        {day.meals.map((pm, i) => <PlanMealRow key={pm.slot} planned={pm} rise={animate ? i : null} size={size} />)}
      </div>
      <ul className="mt-4 space-y-1.5">
        {checks.map(({ met, text }) => (
          <li key={text} className="flex items-start gap-2 text-body-sm">{met ? <Check size={18} strokeWidth={2.75} className="mt-0.5 shrink-0 text-action" aria-hidden /> : <Minus size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-muted" aria-hidden />}{text}</li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { RefreshCw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { findSwap, generatePlan, getMeal } from "@/lib/plan";
import type { DailyPlan, DietPreference, MealSlot } from "@/lib/types";
import { formatQty } from "@/lib/units";
import { clonePlan, DEMO_CALORIES, groceriesFor, groceryChanges, replaceMeal } from "./demo";
import { Reveal } from "./Reveal";
import { spring, tap } from "./springs";

const DIETS: [DietPreference, string][] = [
  ["standard", "I eat anything"],
  ["no_pork", "No pork"],
  ["vegetarian", "Vegetarian"],
  ["microwave_only", "Microwave only"],
];
const SLOTS: [MealSlot, string][] = [
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["dinner", "Dinner"],
  ["snack", "Snack"],
];

function planFor(diet: DietPreference): DailyPlan[] {
  return clonePlan(generatePlan({ dietPreference: diet, mealsPerDay: 3, startDate: "2027-01-01" }));
}

/** Runs the app's real swap logic, not a recording of it. */
export function SwapDemo() {
  const reduce = useReducedMotion();
  const [diet, setDiet] = useState<DietPreference>("standard");
  const [slot, setSlot] = useState<MealSlot>("dinner");
  const [plan, setPlan] = useState(() => planFor("standard"));
  const [seen, setSeen] = useState<string[]>([]);
  const [flash, setFlash] = useState<string[]>([]);

  const day = plan[0];
  const planned = day.meals.find((m) => m.slot === slot)!;
  const meal = getMeal(planned.mealId);
  const groceries = useMemo(() => groceriesFor(plan, DEMO_CALORIES).slice(0, 7), [plan]);

  function show(nextDiet: DietPreference, nextSlot: MealSlot) {
    setDiet(nextDiet);
    setSlot(nextSlot);
    setPlan(planFor(nextDiet));
    setSeen([]);
    setFlash([]);
  }

  function swap() {
    const offered = new Set([...seen, planned.mealId]);
    const nextMeal = findSwap(day, slot, { dietPreference: diet }, undefined, { offeredMealIds: offered });
    if (!nextMeal) return;
    const next = replaceMeal(plan, 1, slot, nextMeal.id);
    const changes = groceryChanges(groceriesFor(plan), groceriesFor(next));
    setSeen(offered.has(nextMeal.id) ? [planned.mealId] : [...offered]);
    setPlan(next);
    setFlash(changes.map((c) => c.key));
    window.setTimeout(() => setFlash([]), 1600);
  }

  return (
    <section id="swap" className="bg-surface">
      <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 py-20 lg:grid-cols-2 lg:gap-16 lg:px-10 lg:py-28 [&>*]:min-w-0">
        <Reveal className="min-w-0">
          <h2 className="text-balance font-serif text-[clamp(2.15rem,4.8vw,3.8rem)] font-medium leading-none tracking-[-0.04em]">Not in the mood? Tap once.</h2>
          <p className="mt-4 max-w-[34rem] text-lg leading-snug text-muted lg:text-xl">
            You get another meal with close to the same calories, and your grocery list updates itself. Go on, try it. This is the real thing.
          </p>
          <div className="mt-8">
            <SlidingPills
              items={DIETS.map(([id, label]) => ({ id, label }))}
              value={diet}
              onChange={(id) => show(id, slot)}
              layoutId="swap-diet"
              ariaLabel="Food preference"
              role="group"
              scroll
            />
          </div>
          <div className="mt-2">
            <SlidingPills
              items={SLOTS.map(([id, label]) => ({ id, label }))}
              value={slot}
              onChange={(id) => show(diet, id)}
              layoutId="swap-slot"
              ariaLabel="Meal"
              role="group"
              scroll
            />
          </div>
        </Reveal>

        <Reveal delay={0.08} className="min-w-0">
          <div className="surface-card rounded-card p-5 lg:p-7" aria-live="polite">
            <div className="flex flex-col items-center text-center">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={meal.id}
                  initial={reduce ? false : { opacity: 0, rotate: -18, scale: 0.86 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={reduce ? undefined : { opacity: 0, rotate: 16, scale: 0.9 }}
                  transition={spring}
                >
                  <Dish meal={meal} className="size-[min(62vw,280px)]" />
                </motion.div>
              </AnimatePresence>
              <h3 className="mt-5 flex min-h-[3.6rem] max-w-[20ch] items-center text-balance font-serif text-[26px] font-medium leading-[1.1] tracking-[-0.04em] lg:text-[32px]">
                {meal.name}
              </h3>
              <p className="tabular-nums text-muted">
                {meal.prepMinutes} min to make, {meal.calories} kcal, {meal.proteinG} g protein
              </p>
              <motion.button
                type="button"
                onClick={swap}
                whileTap={reduce ? undefined : tap}
                className="btn-action mt-5 inline-flex min-h-14 items-center gap-2 rounded-full px-8 text-[17px] font-bold"
              >
                <RefreshCw size={19} aria-hidden /> Swap this meal
              </motion.button>
            </div>

            <div className="surface-card mt-6 rounded-[20px] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold">Grocery list</p>
                <p className="text-xs text-muted">{flash.length ? "Updated just now" : "Week 1 preview"}</p>
              </div>
              <ul className="mt-2 divide-y divide-line">
                {groceries.map((item) => (
                  <motion.li
                    layout={!reduce}
                    key={item.key}
                    className={`flex min-h-11 items-center justify-between gap-3 text-[14px] ${flash.includes(item.key) ? "rounded-xl bg-brand-tint px-2" : ""}`}
                  >
                    <span className="min-w-0 truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">{formatQty(item.qty, item.unit)}</span>
                  </motion.li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

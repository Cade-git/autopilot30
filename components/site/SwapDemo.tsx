"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { findSwap, generatePlan, getMeal } from "@/lib/plan";
import type { DietPreference, MealSlot } from "@/lib/types";
import { formatQty } from "@/lib/units";

const DIETS: [DietPreference, string][] = [["standard", "I eat anything"], ["no_pork", "No pork"], ["vegetarian", "Vegetarian"], ["microwave_only", "Microwave only"]];
const SLOTS: [MealSlot, string][] = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snack"]];

/** Runs the app's real swap logic, not a recording of it. */
export function SwapDemo() {
  const [diet, setDiet] = useState<DietPreference>("standard");
  const [slot, setSlot] = useState<MealSlot>("dinner");
  const [mealId, setMealId] = useState("m14");
  const [seen, setSeen] = useState<string[]>([]);
  const meal = getMeal(mealId);

  function show(nextDiet: DietPreference, nextSlot: MealSlot) {
    const day = generatePlan({ dietPreference: nextDiet, mealsPerDay: 3, startDate: "2027-01-01" })[0];
    setDiet(nextDiet);
    setSlot(nextSlot);
    setMealId(day.meals.find((m) => m.slot === nextSlot)!.mealId);
    setSeen([]);
  }

  function swap() {
    const day = {
      dayNumber: 1,
      date: "2027-01-01",
      meals: [{ slot, mealId, originalMealId: mealId, swapCount: 0, eaten: false }],
    };
    const offered = new Set([...seen, mealId]);
    const next = findSwap(day, slot, { dietPreference: diet }, undefined, { offeredMealIds: offered });
    if (!next) return;
    setSeen(offered.has(next.id) ? [mealId] : [...offered]);
    setMealId(next.id);
  }

  const pill = (active: boolean) =>
    `min-h-11 rounded-full px-4 text-[15px] font-semibold transition-colors ${active ? "bg-ink text-white" : "bg-canvas text-ink hover:bg-inset"}`;

  return (
    <section className="bg-white">
      <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 py-24 lg:grid-cols-2 lg:gap-20 lg:px-10 lg:py-32">
        <div>
          <h2 className="text-balance text-[clamp(2.2rem,4.8vw,4rem)] font-bold leading-none tracking-[-0.04em]">Not in the mood? Tap once.</h2>
          <p className="mt-4 max-w-[34rem] text-lg leading-snug text-muted lg:text-xl">
            You get another meal with close to the same calories, and your grocery list updates itself. Go on, try it. This is the real thing.
          </p>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Food preference">
            {DIETS.map(([id, label]) => <button key={id} type="button" aria-pressed={diet === id} onClick={() => show(id, slot)} className={pill(diet === id)}>{label}</button>)}
          </div>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Meal">
            {SLOTS.map(([id, label]) => <button key={id} type="button" aria-pressed={slot === id} onClick={() => show(diet, id)} className={pill(slot === id)}>{label}</button>)}
          </div>
        </div>

        <div className="flex flex-col items-center text-center" aria-live="polite">
          <div key={meal.id} className="plate-turn"><Dish meal={meal} className="size-[min(72vw,400px)]" /></div>
          <h3 className="mt-6 flex min-h-[4.2rem] max-w-[20ch] items-center text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.04em] lg:text-[34px]">{meal.name}</h3>
          <p className="text-muted">{meal.prepMinutes} min to make, {meal.calories} kcal, {meal.proteinG} g protein</p>
          <p className="mt-2 line-clamp-2 min-h-[3rem] max-w-md text-[15px] text-muted">
            {meal.ingredients.map((i) => `${i.name} (${formatQty(i.qty, i.unit)})`).join(", ")}
          </p>
          <button type="button" onClick={swap} className="mt-5 inline-flex min-h-14 items-center gap-2 rounded-full bg-action px-8 text-[17px] font-bold text-white transition-[background-color,transform] hover:bg-action-dark active:scale-[0.97]">
            <RefreshCw size={19} aria-hidden /> Swap this meal
          </button>
        </div>
      </div>
    </section>
  );
}

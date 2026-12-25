"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { FastFoodPicker } from "@/components/meals/FastFoodPicker";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { checklistRows, DailyChecklist } from "@/components/today/DailyChecklist";
import { MealCard } from "@/components/today/MealCard";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { WeighInCard } from "@/components/today/WeighInCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { currentDayNumber, isPlanFinished } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { dayChecklist, streak } from "@/lib/progress";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";

export default function TodayPage() {
  return <AppScreen>{(state) => <Today state={state} />}</AppScreen>;
}

function Today({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { profile, targets, plan, logs } = state;
  const currentDay = currentDayNumber(profile.startDate, app.today);
  const finished = isPlanFinished(profile.startDate, app.today);

  /** null follows today, including across midnight. */
  const [viewed, setViewed] = useState<number | null>(null);
  const [pickingFor, setPickingFor] = useState<MealSlot | null>(null);

  const day = plan[Math.min(viewed ?? currentDay, currentDay) - 1];
  const log = logs[day.date];
  const portions = dayPortions(day, targets.calorieTarget);
  const checklist = dayChecklist(day, log);
  const hasCompletedDay = plan.some((d) => d.date <= app.today && dayChecklist(d, logs[d.date]).complete);

  return (
    <>
      <StreakHeader
        day={day}
        currentDay={currentDay}
        finished={finished}
        streak={streak(plan, logs, app.today)}
        onChangeDay={(n) => setViewed(n === currentDay ? null : n)}
      />

      {finished && (
        <Card className="space-y-3 text-center">
          <p className="card-title">Day 30 of 30 · Plan complete</p>
          <p className="text-sm text-muted">Your weigh-in history carries over.</p>
          <Button onClick={() => { app.startNewThirtyDays(); setViewed(null); window.scrollTo(0, 0); }}>Start a new 30 days</Button>
        </Card>
      )}

      {checklist.complete && (
        <p className="flex animate-fade items-center justify-center gap-2 rounded-card bg-brand-tint p-4 font-semibold text-emerald-700">
          <CircleCheck size={22} aria-hidden /> Day {day.dayNumber} complete. Autopilot on.
        </p>
      )}

      {hasCompletedDay && !state.settings.installBannerDismissed && (
        <InstallBanner onDismiss={() => app.updateSettings({ installBannerDismissed: true })} />
      )}

      <DailyChecklist rows={checklistRows(checklist, log, targets, profile.units)} />

      <p className="text-center text-[13px] tabular-nums text-muted">
        Target {targets.calorieTarget.toLocaleString("en-US")} kcal · Protein {targets.proteinFloorG} g+ · Steps {targets.stepTarget.toLocaleString("en-US")}
      </p>

      <section id="meals" className="scroll-mt-4 space-y-3" aria-label="Meals">
        {day.meals.map((pm) => (
          <MealCard
            key={`${day.date}-${pm.slot}`}
            planned={pm}
            size={portions[pm.slot]}
            onSwap={() => { if (!app.swapMeal(day.date, pm.slot)) toast("No close swap available for this meal."); }}
            onToggleEaten={() => app.toggleEaten(day.date, pm.slot)}
            onEatingOut={() => setPickingFor(pm.slot)}
            onUsePlanned={() => app.setFastFood(day.date, pm.slot, undefined)}
          />
        ))}
      </section>

      <StepsCard
        steps={log?.steps}
        target={targets.stepTarget}
        done={checklist.stepsDone}
        onChange={(steps) => app.setSteps(day.date, steps)}
        onToggleDone={() => app.toggleStepsDone(day.date)}
      />
      <WeighInCard key={day.date} weightKg={log?.weightKg} units={profile.units} onSave={(kg) => app.setWeight(day.date, kg)} />

      {pickingFor && (
        <FastFoodPicker
          diet={profile.dietPreference}
          onClose={() => setPickingFor(null)}
          onPick={(orderId) => { app.setFastFood(day.date, pickingFor, orderId); setPickingFor(null); }}
        />
      )}
    </>
  );
}

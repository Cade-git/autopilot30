"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { FastFoodPicker } from "@/components/meals/FastFoodPicker";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { checklistRows, DailyChecklist } from "@/components/today/DailyChecklist";
import { SwapMealSheet } from "@/components/meals/SwapMealSheet";
import { CycleCompleteBanner } from "@/components/plan/CycleCompleteBanner";
import { CheckInCard } from "@/components/today/CheckInCard";
import { MealCard, MealRow } from "@/components/today/MealCard";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { TodayMacros } from "@/components/today/TodayMacros";
import { PaceCard } from "@/components/today/PaceCard";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { WeighInCard } from "@/components/today/WeighInCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DislikedMealNote } from "@/components/meals/DislikeNotes";
import { failureText, useToast } from "@/components/ui/Toast";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { getCheckIn, isProposal, targetsOn } from "@/lib/checkin";
import { isDemo } from "@/lib/demo";
import { dislikesOnPlate } from "@/lib/dislikedPlan";
import { cycleStartDateOf } from "@/lib/cycle";
import { computeEatenMacros } from "@/lib/logic";
import { currentDayNumber, isPlanFinished } from "@/lib/plan";
import { readInstallDismissed, writeInstallDismissed } from "@/lib/pwa";
import { dayPortions, swapDayNote } from "@/lib/portions";
import { dayChecklist, streak } from "@/lib/progress";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";

const SharePlanButton = dynamic(() => import("@/components/share/SharePlanButton").then((mod) => mod.SharePlanButton));

export default function TodayPage() {
  return <AppScreen>{(state) => <Today state={state} />}</AppScreen>;
}

function Today({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { profile, plan, logs } = state;
  const cycleStart = cycleStartDateOf(state) || profile.startDate;
  const currentDay = currentDayNumber(cycleStart, app.today);
  const finished = isPlanFinished(cycleStart, app.today);

  /** null follows today, including across midnight. */
  const [viewed, setViewed] = useState<number | null>(null);
  const [pickingFor, setPickingFor] = useState<MealSlot | null>(null);
  const [swapping, setSwapping] = useState<MealSlot | null>(null);
  /** A meal the user opened; otherwise the next uneaten one is in focus. */
  const [opened, setOpened] = useState<MealSlot | null>(null);
  const [installDismissed, setInstallDismissed] = useState(state.settings.installBannerDismissed);

  useEffect(() => {
    if (readInstallDismissed(window.localStorage) || state.settings.installBannerDismissed) setInstallDismissed(true);
  }, [state.settings.installBannerDismissed]);

  const day = plan[Math.min(viewed ?? currentDay, currentDay) - 1];
  const log = logs[day.date];
  const targets = targetsOn(state, day.date);
  const checkIn = viewed === null ? getCheckIn(state, app.today) : null;
  const focus = day.meals.find((m) => (opened ? m.slot === opened : !m.eaten));
  const portions = dayPortions(day, targets.calorieTarget, targets.proteinFloorG);
  const checklist = dayChecklist(day, log);
  const hasCompletedDay = plan.some((d) => d.date <= app.today && dayChecklist(d, logs[d.date]).complete);

  async function startOver() {
    const failure = isDemo(state) ? ((await app.reloadDemo()) ? null : "offline") : await app.startNewThirtyDays();
    if (failure) return toast(failureText(failure));
    setViewed(null);
    window.scrollTo(0, 0);
  }

  function answerCheckIn(approved: boolean) {
    app.answerCheckIn(approved);
    if (checkIn && isProposal(checkIn)) toast(approved ? "Done. Your new plan starts tomorrow." : "No problem. Nothing changes.");
  }

  function toggleEaten(slot: MealSlot) {
    app.toggleEaten(day.date, slot);
    setOpened(null);
  }

  return (
    <>
      <StreakHeader
        day={day}
        currentDay={currentDay}
        finished={finished}
        streak={streak(plan, logs, app.today)}
        onChangeDay={(n) => { setViewed(n === currentDay ? null : n); setOpened(null); }}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <div className="space-y-4">
          <CycleCompleteBanner state={state} today={app.today} />
          {finished && (
            <Card className="space-y-3 text-center">
              <p className="card-title">Day 30 of 30 · Plan complete</p>
              <p className="text-sm text-muted">Your weigh-in history carries over.</p>
              <Button onClick={startOver}>{isDemo(state) ? "Restart the demo" : "Start a new 30 days"}</Button>
            </Card>
          )}
          {checkIn && <CheckInCard checkIn={checkIn} onAnswer={answerCheckIn} />}
          <DailyChecklist
            rows={checklistRows(checklist, log, targets, profile.units)}
            footer={<PaceCard checklist={checklist} logs={logs} today={app.today} units={profile.units} />}
          />

          <section id="meals" className="scroll-mt-[calc(72px+env(safe-area-inset-top))] space-y-4" aria-label="Meals">
            {swapDayNote(day, targets.calorieTarget, targets.proteinFloorG) && (
              <p className="px-1 text-sm text-muted">{swapDayNote(day, targets.calorieTarget, targets.proteinFloorG)}</p>
            )}
            {focus && (
              <MealCard
                key={`${day.date}-${focus.slot}`}
                planned={focus}
                note={day.date >= app.today && dislikesOnPlate(focus, state.foodDislikes).length > 0 ? <DislikedMealNote planned={focus} state={state} /> : undefined}
                size={portions[focus.slot]}
                onSwap={() => { setOpened(focus.slot); setSwapping(focus.slot); }}
                onToggleEaten={() => toggleEaten(focus.slot)}
                onEatingOut={() => setPickingFor(focus.slot)}
                onUsePlanned={() => {
                  const previous = focus.fastFoodOrderId;
                  app.setFastFood(day.date, focus.slot, undefined);
                  toast("Back to your planned meal.", {
                    actionLabel: "Undo",
                    onAction: () => app.setFastFood(day.date, focus.slot, previous),
                  });
                }}
              />
            )}
            <ul className="surface-card divide-y divide-line rounded-card px-3 py-1">
              {day.meals.filter((m) => m !== focus).map((m) => (
                <MealRow
                  key={m.slot}
                  planned={m}
                  note={day.date >= app.today ? <DislikedMealNote planned={m} state={state} action={false} /> : undefined}
                  onOpen={() => { setOpened(m.slot); document.getElementById("meals")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }}
                  onToggleEaten={() => toggleEaten(m.slot)}
                />
              ))}
            </ul>
          </section>

          {checklist.complete && (
            <p className="flex animate-fade items-center justify-center gap-2 rounded-card bg-pale p-5 font-serif text-[20px] font-medium text-action">
              <span className="grid size-7 place-items-center rounded-full bg-action text-white"><CircleCheck size={16} strokeWidth={2.75} aria-hidden /></span>
              Day {day.dayNumber} complete. EasyLean on.
            </p>
          )}

          <TodayMacros day={day} calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} extraFoods={log?.extraFoods} />
          <div className="flex items-center justify-between gap-3 px-1">
            <Link href="/meals?eatingOut=1" className="min-h-11 text-sm font-semibold text-action">Eating out?</Link>
            <div className="min-w-[11rem]">
              <SharePlanButton calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} compact />
            </div>
          </div>
          {(log?.extraFoods?.length ?? 0) > 0 && (
            <Card className="space-y-2">
              <p className="text-sm font-semibold">Logged foods</p>
              <ul className="divide-y divide-line">
                {log!.extraFoods!.map((food) => (
                  <li key={food.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{food.name}</span>
                      <span className="block text-xs tabular-nums text-muted">{Math.round(food.calories)} kcal · {Math.round(food.proteinG)}g protein</span>
                    </span>
                    <button type="button" className="min-h-11 min-w-11 text-sm font-semibold text-muted" onClick={() => app.removeLoggedFood(day.date, food.id)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <OptionalExtras date={day.date} dayNumber={day.dayNumber} />
        </div>

        <div className="space-y-4">
          <StepsCard
            steps={log?.steps}
            target={targets.stepTarget}
            done={checklist.stepsDone}
            onChange={(steps) => app.setSteps(day.date, steps)}
            onToggleDone={() => app.toggleStepsDone(day.date)}
          />
          <WeighInCard key={day.date} weightKg={log?.weightKg} units={profile.units} heightCm={profile.heightCm} onSave={(kg) => app.setWeight(day.date, kg)} />
          <p className="text-center text-[13px] tabular-nums text-muted">
            Target {targets.calorieTarget.toLocaleString("en-US")} kcal · Protein {targets.proteinFloorG} g+ · Steps {targets.stepTarget.toLocaleString("en-US")}
          </p>
          <WhyThisNumber targets={targets} profile={profile} className="!mt-0" />
          {hasCompletedDay && !installDismissed && (
            <InstallBanner
              onDismiss={() => {
                writeInstallDismissed(window.localStorage);
                setInstallDismissed(true);
                app.updateSettings({ installBannerDismissed: true });
              }}
            />
          )}
        </div>
      </div>

      {pickingFor && (
        <FastFoodPicker
          diet={profile.dietPreference}
          foodDislikes={state.foodDislikes}
          remainingCalories={Math.max(0, targets.calorieTarget - computeEatenMacros(day, targets.calorieTarget, log?.extraFoods).calories)}
          remainingProteinG={Math.max(0, targets.proteinFloorG - computeEatenMacros(day, targets.calorieTarget, log?.extraFoods).proteinG)}
          onClose={() => setPickingFor(null)}
          onPick={(orderId) => {
            const previous = day.meals.find((meal) => meal.slot === pickingFor)?.fastFoodOrderId;
            app.setFastFood(day.date, pickingFor, orderId);
            setPickingFor(null);
            toast("Logged as eating out.", {
              actionLabel: "Undo",
              onAction: () => app.setFastFood(day.date, pickingFor, previous),
            });
          }}
        />
      )}
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}

"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { FastFoodPicker } from "@/components/meals/FastFoodPicker";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { checklistRows, DailyChecklist } from "@/components/today/DailyChecklist";
import { SwapMealSheet } from "@/components/meals/SwapMealSheet";
import { CycleCompleteBanner } from "@/components/plan/CycleCompleteBanner";
import { CheckInCard } from "@/components/today/CheckInCard";
import { MealCard, MealRow } from "@/components/today/MealCard";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { TodayMacros } from "@/components/today/TodayMacros";
import { PersonalizeCard } from "@/components/today/PersonalizeCard";
import { WeeklyNote } from "@/components/today/WeeklyNote";
import { PaceCard } from "@/components/today/PaceCard";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { WeighInCard } from "@/components/today/WeighInCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { failureText, useToast } from "@/components/ui/Toast";
import { isProposal, targetsOn } from "@/lib/checkin";
import { hasAllergies } from "@/lib/logic/allergens";
import { fitOf, hasPersonalized, SLOT_PLURAL } from "@/lib/logic/personal";
import { planCheckIn, weeklyNote, weeklyNoteText } from "@/lib/weekly";
import { isDemo, isFilming } from "@/lib/demo";
import { cycleStartDateOf } from "@/lib/cycle";
import { computeEatenMacros } from "@/lib/logic";
import { currentDayNumber, isPlanFinished, slotsFor } from "@/lib/plan";
import { readInstallDismissed, writeInstallDismissed } from "@/lib/pwa";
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
  const checkIn = viewed === null ? planCheckIn(state, app.today) : null;
  const note = viewed === null ? weeklyNote(state, app.today) : null;
  const askMore = viewed === null && !note && !isDemo(state) && !isFilming(state) && !state.personal.moreClosed && !hasPersonalized(state.personal);
  const missing = hasAllergies(state.personal) && viewed === null
    ? slotsFor(profile.mealsPerDay, fitOf(state.personal).snack).filter((slot) => !day.meals.some((m) => m.slot === slot))
    : [];
  const focus = day.meals.find((m) => (opened ? m.slot === opened : !m.eaten));
  const portions = dayPortions(day, targets.calorieTarget);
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
          {note && <WeeklyNote text={weeklyNoteText(note)} onClose={app.closeWeeklyNote} />}
          {askMore && <PersonalizeCard onClose={app.closePersonalizeCard} />}
          {missing.length > 0 && (
            <Card className="rounded-[22px] text-sm">
              None of our {missing.map((slot) => SLOT_PLURAL[slot]).join(" or ")} are safe with your allergies, so your other meals are bigger. <Link href="/meals" className="font-semibold text-action">Add your own recipe</Link> to fill the gap.
            </Card>
          )}
          {finished && (
            <Card className="space-y-3 text-center">
              <p className="card-title">Day 30 of 30 · Plan complete</p>
              <p className="text-sm text-muted">Your weigh-in history carries over.</p>
              <Button onClick={startOver}>{isDemo(state) ? "Restart the demo" : "Start a new 30 days"}</Button>
            </Card>
          )}
          {checkIn && <CheckInCard checkIn={checkIn} onAnswer={answerCheckIn} />}
          <PaceCard checklist={checklist} logs={logs} today={app.today} units={profile.units} />
          <DailyChecklist rows={checklistRows(checklist, log, targets, profile.units)} />

          <section id="meals" className="scroll-mt-[calc(72px+env(safe-area-inset-top))] space-y-2" aria-label="Meals">
            {focus && (
              <MealCard
                key={`${day.date}-${focus.slot}`}
                planned={focus}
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
            <ul className="divide-y divide-line px-1">
              {day.meals.filter((m) => m !== focus).map((m) => (
                <MealRow
                  key={m.slot}
                  planned={m}
                  onOpen={() => { setOpened(m.slot); document.getElementById("meals")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }}
                  onToggleEaten={() => toggleEaten(m.slot)}
                />
              ))}
            </ul>
          </section>

          {checklist.complete && (
            <p className="flex animate-fade items-center justify-center gap-2 rounded-card bg-brand-tint p-5 text-lg font-semibold text-action">
              <CircleCheck size={24} aria-hidden /> Day {day.dayNumber} complete. EasyLean on.
            </p>
          )}

          <TodayMacros day={day} calorieTarget={targets.calorieTarget} extraFoods={log?.extraFoods} />
          <div className="flex items-center justify-between gap-3 px-1">
            <Link href="/meals?eatingOut=1" className="min-h-11 text-sm font-semibold text-action">Eating out?</Link>
            <div className="min-w-[11rem]">
              <SharePlanButton calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} compact />
            </div>
          </div>
          {(log?.extraFoods?.length ?? 0) > 0 && (
            <Card className="space-y-2 rounded-[22px]">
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
          <WeighInCard key={day.date} weightKg={log?.weightKg} units={profile.units} onSave={(kg) => app.setWeight(day.date, kg)} />
          <p className="text-center text-[13px] tabular-nums text-muted">
            Target {targets.calorieTarget.toLocaleString("en-US")} kcal · Protein {targets.proteinFloorG} g+ · Steps {targets.stepTarget.toLocaleString("en-US")}
          </p>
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
          allergic={hasAllergies(state.personal)}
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

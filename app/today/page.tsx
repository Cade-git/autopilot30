"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { ClipboardOffer } from "@/components/meals/ClipboardOffer";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { ShareTodayButton } from "@/components/share/ShareTodayButton";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { checklistRows, DailyChecklist } from "@/components/today/DailyChecklist";
import { SwapMealSheet } from "@/components/meals/SwapMealSheet";
import { CheckInCard } from "@/components/today/CheckInCard";
import { NewTargetsCard } from "@/components/today/NewTargetsCard";
import { OffPlanSheet } from "@/components/today/OffPlanSheet";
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
import { pairSplit } from "@/lib/batch";
import { CALORIE_FLOOR } from "@/lib/calc";
import { getCheckIn, isProposal, targetsOn } from "@/lib/checkin";
import { isDemo } from "@/lib/demo";
import { dislikesOnPlate } from "@/lib/dislikedPlan";
import { cycleStartDateOf } from "@/lib/cycle";
import { DATES_NOTE } from "@/lib/freshness";
import { toThaw, bestSoon } from "@/lib/kitchen";
import { offPlanNote } from "@/lib/rebalance";
import { offPlanSlots } from "@/lib/undoOffPlan";
import { currentDayNumber, isPlanFinished, SLOT_LABEL } from "@/lib/plan";
import { readInstallDismissed, writeInstallDismissed } from "@/lib/pwa";
import { dayPortions, slotBudget, swapDayNote } from "@/lib/portions";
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

  // A reminder about food to use opens the swap it suggests.
  useEffect(() => {
    const slot = new URLSearchParams(window.location.search).get("swap");
    if (slot && ["breakfast", "lunch", "dinner", "snack"].includes(slot)) setSwapping(slot as MealSlot);
  }, []);

  const day = plan[Math.min(viewed ?? currentDay, currentDay) - 1];
  const log = logs[day.date];
  const targets = targetsOn(state, day.date);
  // The sample shows the check-in as a question. Real targets follow the weigh-ins by themselves (lib/recheck.ts).
  const checkIn = viewed === null && isDemo(state) ? getCheckIn(state, app.today) : null;
  const newTargets = viewed === null ? state.settings.newTargets : null;
  const thaw = viewed === null ? toThaw(state, app.today) : null;
  const extraKcal = (log?.extraFoods ?? []).reduce((sum, food) => sum + food.calories, 0);
  const dayNote = offPlanNote(day, targets.calorieTarget, extraKcal) ?? swapDayNote(day, targets.calorieTarget, targets.proteinFloorG);
  const offPlan = offPlanSlots(state, day);
  const focus = day.meals.find((m) => (opened ? m.slot === opened : !m.eaten));
  const portions = dayPortions(day, targets.calorieTarget, targets.proteinFloorG);
  const checklist = dayChecklist(day, log);
  const hasCompletedDay = plan.some((d) => d.date <= app.today && dayChecklist(d, logs[d.date]).complete);

  async function startOver() {
    if (!(await app.reloadDemo())) return toast(failureText("offline"));
    setViewed(null);
    window.scrollTo(0, 0);
  }

  function answerCheckIn(approved: boolean) {
    app.answerCheckIn(approved);
    if (checkIn && isProposal(checkIn)) toast(approved ? "Done. Your new plan starts tomorrow." : "No problem. Nothing changes.");
  }

  function undoOffPlan(slot: MealSlot) {
    app.undoOffPlan(day.date, slot);
    setOpened(null);
    toast(`Your planned ${SLOT_LABEL[slot].toLowerCase()} is back.`);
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
        streak={streak(plan, logs, app.today, state.settings.streak)}
        onChangeDay={(n) => { setViewed(n === currentDay ? null : n); setOpened(null); }}
      />
      <div className="flex justify-end">
        <ShareTodayButton />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <div className="space-y-4">
          {finished && isDemo(state) && (
            <Card className="space-y-3 text-center">
              <p className="card-title">Day 30 of 30 · Plan complete</p>
              <p className="text-sm text-muted">Your weigh-in history carries over.</p>
              <Button onClick={startOver}>Restart the demo</Button>
            </Card>
          )}
          {newTargets && <NewTargetsCard targets={newTargets} units={profile.units} onDone={app.seenNewTargets} />}
          {checkIn && <CheckInCard checkIn={checkIn} onAnswer={answerCheckIn} />}
          <PaceCard checklist={checklist} logs={logs} today={app.today} units={profile.units} />
          <DailyChecklist rows={checklistRows(checklist, log, targets, profile.units)} />

          <section id="meals" className="scroll-mt-[calc(72px+env(safe-area-inset-top))] space-y-2" aria-label="Meals">
            {dayNote && <p className="px-1 text-sm text-muted">{dayNote}</p>}
            {offPlan.map((slot) => (
              <div key={slot} className="flex min-h-11 items-center justify-between gap-3 rounded-[18px] border border-line bg-surface py-1 pl-4 pr-1">
                <p className="text-sm">You ate something else for {SLOT_LABEL[slot].toLowerCase()}.</p>
                <button type="button" onClick={() => undoOffPlan(slot)} aria-label={`Undo: put your planned ${SLOT_LABEL[slot].toLowerCase()} back`} className="min-h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold text-action">Undo</button>
              </div>
            ))}
            {thaw && <p className="px-1 text-sm text-muted">Move the {listNames(thaw.foods)} from the freezer to the fridge today, for tomorrow&apos;s {thaw.meal}.</p>}
            {focus && (
              <MealCard
                key={`${day.date}-${focus.slot}`}
                planned={focus}
                note={day.date >= app.today && dislikesOnPlate(focus, state.foodDislikes).length > 0 ? <DislikedMealNote planned={focus} state={state} /> : <UseSoonNote foods={bestSoon(state, day.date, focus.slot, app.today)} />}
                size={portions[focus.slot]}
                slotBudgetKcal={slotBudget(day, focus.slot, targets.calorieTarget)}
                pair={pairSplit(plan, day, focus.slot, (date) => targetsOn(state, date), CALORIE_FLOOR[profile.sex])}
                eater={{ dislikes: state.foodDislikes, diet: profile.dietPreference }}
                onSwap={() => { setOpened(focus.slot); setSwapping(focus.slot); }}
                onToggleEaten={() => toggleEaten(focus.slot)}
                onSomethingElse={() => setPickingFor(focus.slot)}
                onUsePlanned={() => {
                  const undo = app.rememberDay(day.date);
                  app.setFastFood(day.date, focus.slot, undefined);
                  toast("Back to your planned meal.", {
                    actionLabel: "Undo",
                    onAction: undo,
                  });
                }}
              />
            )}
            <ul className="divide-y divide-line px-1">
              {day.meals.filter((m) => m !== focus).map((m) => (
                <MealRow
                  key={m.slot}
                  planned={m}
                  note={day.date >= app.today ? dislikesOnPlate(m, state.foodDislikes).length > 0 ? <DislikedMealNote planned={m} state={state} action={false} /> : <UseSoonNote foods={bestSoon(state, day.date, m.slot, app.today)} /> : undefined}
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

          <TodayMacros day={day} calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} extraFoods={log?.extraFoods} />
          <div className="flex items-center justify-between gap-3 px-1">
            <Link href="/meals?eatingOut=1" className="min-h-11 text-sm font-semibold text-action">Eating out?</Link>
            <div className="min-w-[11rem]">
              <SharePlanButton calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} compact />
            </div>
          </div>
          {!isDemo(state) && <ClipboardOffer />}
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

      {pickingFor && <OffPlanSheet state={state} date={day.date} slot={pickingFor} onClose={() => { setPickingFor(null); setOpened(null); }} />}
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}

const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Only when it matters: food in this meal that is best used by tomorrow. */
function UseSoonNote({ foods }: { foods: string[] }) {
  if (!foods.length) return null;
  return <span className="mt-0.5 block text-[13px] text-streak-dark">Use soon: {listNames(foods)}. {DATES_NOTE}</span>;
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { ClipboardOffer } from "@/components/meals/ClipboardOffer";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { checklistRows, DailyChecklist, paceLine } from "@/components/today/DailyChecklist";
import { DayDoneBanner } from "@/components/today/DayDoneBanner";
import { SwapMealSheet } from "@/components/meals/SwapMealSheet";
import { CheckInCard } from "@/components/today/CheckInCard";
import { NewTargetsCard } from "@/components/today/NewTargetsCard";
import { OffPlanSheet } from "@/components/today/OffPlanSheet";
import { MEAL_HEADING_ID, MealCard, MealRow } from "@/components/today/MealCard";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { TodayMacros } from "@/components/today/TodayMacros";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { WeighInCard } from "@/components/today/WeighInCard";
import { HouseholdAsk } from "@/components/household/HouseholdAsk";
import { tableOn } from "@/components/household/tableOn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DislikedMealNote } from "@/components/meals/DislikeNotes";
import { failureText, useToast } from "@/components/ui/Toast";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { pairSplit } from "@/lib/batch";
import { CALORIE_FLOOR } from "@/lib/calc";
import { getCheckIn, isProposal, targetsOn } from "@/lib/checkin";
import { weekdayOf } from "@/lib/dates";
import { dayDone } from "@/lib/dayDone";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { dislikesOnPlate } from "@/lib/dislikedPlan";
import { cycleStartDateOf } from "@/lib/cycle";
import { DATES_NOTE } from "@/lib/freshness";
import { toThaw, bestSoon } from "@/lib/kitchen";
import { offPlanNote } from "@/lib/rebalance";
import { offPlanSlots } from "@/lib/undoOffPlan";
import { currentDayNumber, isPlanFinished, SLOT_LABEL } from "@/lib/plan";
import { isIosDevice, readInstallDismissed, writeInstallDismissed } from "@/lib/pwa";
import { dayPortions, slotBudget, swapDayNote } from "@/lib/portions";
import { dayChecklist, daysFollowed } from "@/lib/progress";
import { openShareToday } from "@/lib/shareEvent";
import { useApp } from "@/lib/store";
import type { DailyLog, MealSlot, PlannedMeal } from "@/lib/types";

const NextStepCard = dynamic(() => import("@/components/today/NextStepCard").then((mod) => mod.NextStepCard), { ssr: false });
const WeekSheet = dynamic(() => import("@/components/today/WeekSheet").then((mod) => mod.WeekSheet), { ssr: false });

/** The day that was already cheered for, so a second tick of the same thing stays quiet. */
let cheered = "";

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

  const [ios, setIos] = useState(true);
  useEffect(() => setIos(isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)), []);
  const [weekOpen, setWeekOpen] = useState(false);

  /** What a screen reader hears after a tap that only changes the picture. */
  const [said, setSaid] = useState("");
  const day = plan[Math.min(viewed ?? currentDay, currentDay) - 1];
  const past = day.date < app.today;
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

  const done = dayDone(state, day, app.today);
  const tableAt = (m: PlannedMeal) => tableOn(state, app.household, day, m, portions[m.slot].portion, pairSplit(plan, day, m.slot, (date) => targetsOn(state, date), CALORIE_FLOOR[profile.sex])?.savedPortion);
  // One question at a time, and only until it is answered.
  const asksHousehold = !past && !isDemo(state) && !isFilming(state) && !state.settings.householdAsked && !state.household && !state.sharedDinners;

  // A reminder about food to use opens the swap it suggests, once, unless that meal is eaten by now.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("week")) {
      url.searchParams.delete("week");
      window.history.replaceState(null, "", url);
      setWeekOpen(true);
    }
    const slot = url.searchParams.get("swap");
    if (!slot) return;
    url.searchParams.delete("swap");
    window.history.replaceState(null, "", url);
    const meal = day.meals.find((m) => m.slot === slot);
    if (meal && !meal.eaten) setSwapping(meal.slot);
  }, [day]);

  // Only for something they just did: not when a finished day opens, or arrives from another device.
  const acted = useRef(false);
  const before = useRef({ date: day.date, complete: checklist.complete });
  useEffect(() => {
    const was = before.current;
    before.current = { date: day.date, complete: checklist.complete };
    if (!acted.current || was.date !== day.date || was.complete || !checklist.complete || day.date !== app.today || cheered === day.date) return;
    cheered = day.date;
    const canShare = !isDemo(state) && !isFilming(state) && !demoSessionActive();
    toast(`Day ${day.dayNumber} complete.`, canShare ? { actionLabel: "Share", onAction: openShareToday } : undefined);
  }, [app.today, checklist.complete, day, state, toast]);

  // Marking a meal eaten takes its button off the screen. Whoever was on it goes on at the next meal.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    (document.getElementById(MEAL_HEADING_ID) ?? document.getElementById("meals"))?.focus({ preventScroll: true });
  });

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
    const eaten = !day.meals.find((m) => m.slot === slot)?.eaten;
    acted.current = true;
    refocus.current = true;
    app.toggleEaten(day.date, slot);
    setOpened(null);
    setSaid(`${SLOT_LABEL[slot]} ${eaten ? "eaten" : "not eaten"}, ${checklist.mealsEaten + (eaten ? 1 : -1)} of ${checklist.mealsTotal}`);
  }

  function saveWeight(weightKg: number | undefined) {
    const saved = log?.weightKg;
    app.setWeight(day.date, weightKg);
    toast(weightKg === undefined ? "Weigh-in removed." : "Weigh-in saved.", { actionLabel: "Undo", onAction: () => app.setWeight(day.date, saved) });
  }

  return (
    <>
      <StreakHeader
        day={day}
        currentDay={currentDay}
        finished={finished}
        followed={daysFollowed(state)}
        onChangeDay={(n) => { setViewed(n === currentDay ? null : n); setOpened(null); }}
      />
      <p role="status" className="sr-only">{said}</p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        <div className="space-y-4">
          {done && <DayDoneBanner done={done} />}
          {asksHousehold && <HouseholdAsk />}
          {!past && !asksHousehold && !isDemo(state) && !isFilming(state) && (
            <NextStepCard firstDayDone={hasCompletedDay || currentDay > 1} onInstallDismissed={() => app.updateSettings({ installBannerDismissed: true })} />
          )}
          {finished && isDemo(state) && (
            <Card className="space-y-3 text-center">
              <p className="card-title">Day 30 of 30 · Plan complete</p>
              <p className="text-sm text-muted">Your weigh-in history carries over.</p>
              <Button onClick={startOver}>Restart the demo</Button>
            </Card>
          )}
          {newTargets && <NewTargetsCard targets={newTargets} units={profile.units} onDone={app.seenNewTargets} />}
          {checkIn && <CheckInCard checkIn={checkIn} onAnswer={answerCheckIn} />}
          <DailyChecklist rows={checklistRows(checklist, log, targets, profile.units)} footer={past ? undefined : paceLine(checklist, logs, app.today, profile.units)} />

          <section id="meals" tabIndex={-1} className="scroll-mt-[calc(72px+env(safe-area-inset-top))] space-y-2 outline-none" aria-labelledby="meals-heading">
            <h2 id="meals-heading" className="sr-only">Meals</h2>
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
                table={tableAt(focus)}
                slotBudgetKcal={slotBudget(day, focus.slot, targets.calorieTarget)}
                pair={pairSplit(plan, day, focus.slot, (date) => targetsOn(state, date), CALORIE_FLOOR[profile.sex])}
                eater={{ dislikes: state.foodDislikes, diet: profile.dietPreference }}
                onSwap={past ? undefined : () => { setOpened(focus.slot); setSwapping(focus.slot); }}
                onToggleEaten={() => toggleEaten(focus.slot)}
                onSomethingElse={() => { acted.current = true; setPickingFor(focus.slot); }}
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
                  table={tableAt(m)}
                  note={day.date >= app.today ? dislikesOnPlate(m, state.foodDislikes).length > 0 ? <DislikedMealNote planned={m} state={state} action={false} /> : <UseSoonNote foods={bestSoon(state, day.date, m.slot, app.today)} /> : undefined}
                  onOpen={() => { setOpened(m.slot); document.getElementById("meals")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }}
                  onToggleEaten={() => toggleEaten(m.slot)}
                />
              ))}
            </ul>
          </section>

          <TodayMacros dayName={past ? weekdayOf(day.date) : undefined} day={day} calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} extraFoods={log?.extraFoods} />
          {!past && <Link href="/meals?eatingOut=1" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-action">Eating out?</Link>}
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

          <OptionalExtras date={day.date} dayNumber={day.dayNumber} onSaid={setSaid} />
        </div>

        <div className="space-y-4">
          <StepsCard
            steps={log?.steps}
            target={targets.stepTarget}
            done={checklist.stepsDone}
            isToday={!past}
            onChange={(steps) => { acted.current = true; app.setSteps(day.date, steps); }}
            onToggleDone={() => { acted.current = true; app.toggleStepsDone(day.date); }}
          />
          <WeighInCard key={day.date} weightKg={log?.weightKg} units={profile.units} heightCm={profile.heightCm} lastKg={lastWeightKg(logs, day.date) ?? profile.startWeightKg} onSave={saveWeight} onRemove={() => saveWeight(undefined)} />
          <p className="text-center text-[13px] tabular-nums text-muted">
            Target {targets.calorieTarget.toLocaleString("en-US")} kcal · Protein {targets.proteinFloorG} g+ · Steps {targets.stepTarget.toLocaleString("en-US")}
          </p>
          <WhyThisNumber targets={targets} profile={profile} className="!mt-0" />
          {hasCompletedDay && !installDismissed && !ios && (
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
      {weekOpen && <WeekSheet plan={plan} today={app.today} onClose={() => setWeekOpen(false)} />}
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}

/** The weigh-in before a date. */
const lastWeightKg = (logs: Record<string, DailyLog>, date: string): number | undefined =>
  Object.values(logs).filter((l) => l.date < date && l.weightKg !== undefined).sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg;

const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Only when it matters: food in this meal that is best used by tomorrow. */
function UseSoonNote({ foods }: { foods: string[] }) {
  if (!foods.length) return null;
  return <span className="mt-0.5 block text-[13px] text-streak-dark">Use soon: {listNames(foods)}. {DATES_NOTE}</span>;
}

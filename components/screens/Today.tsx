"use client";

import dynamic from "next/dynamic";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createSameSpotGuard } from "@/lib/ui/sameSpotGuard";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { ClipboardOffer } from "@/components/meals/ClipboardOffer";
import { MealsViewLink } from "@/components/meals/MealsViewLink";
import { checklistRows, DailyChecklist, paceLine } from "@/components/today/DailyChecklist";
import { DayDoneBanner } from "@/components/today/DayDoneBanner";
import { DinnerPreview, UndoLine } from "@/components/today/DinnerPreview";
import { SwapMealSheet } from "@/components/meals/SwapMealSheet";
import { CheckInCard } from "@/components/today/CheckInCard";
import { NewTargetsCard } from "@/components/today/NewTargetsCard";
import { OffPlanSheet } from "@/components/today/OffPlanSheet";
import { MEAL_HEADING_ID, MealCard, MealRow } from "@/components/today/MealCard";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { TodayMacros } from "@/components/today/TodayMacros";
import { StepsCard } from "@/components/today/StepsCard";
import { StreakHeader } from "@/components/today/StreakHeader";
import { useMealHour } from "@/components/today/useMealHour";
import { CARD_INSET, CARD_PAD, cardIsAbove, dinnerLine, topBarBottom } from "@/components/today/todayLayout";
import { WeighInCard } from "@/components/today/WeighInCard";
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
import { HOUSEHOLD_NOTICE } from "@/lib/householdNotice";
import { toThaw, bestSoon } from "@/lib/kitchen";
import { mealNow, slotAt } from "@/lib/mealNow";
import { WEEK_CARD_DAYS, writeWeekCard } from "@/lib/ui/weekCard";
import { offPlanNote } from "@/lib/rebalance";
import { offPlanSlots } from "@/lib/undoOffPlan";
import { currentDayNumber, isPlanFinished, SLOT_LABEL } from "@/lib/plan";
import { dayPortions, slotBudget, swapDayNote } from "@/lib/portions";
import { dayChecklist, daysFollowed } from "@/lib/progress";
import { openShareToday } from "@/lib/shareEvent";
import { useApp } from "@/lib/store";
import type { DailyLog, MealSlot, PlannedMeal } from "@/lib/types";
import { listed } from "@/lib/wording";

const NextStepCard = dynamic(() => import("@/components/today/NextStepCard").then((mod) => mod.NextStepCard), { ssr: false });
const HouseholdAsk = dynamic(() => import("@/components/household/HouseholdAsk").then((mod) => mod.HouseholdAsk), { ssr: false });
const HouseholdNotice = dynamic(() => import("@/components/household/HouseholdNotice").then((mod) => mod.HouseholdNotice), { ssr: false });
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
  /** A meal the user opened; otherwise the one for this time of day is in focus. */
  const [opened, setOpened] = useState<MealSlot | null>(null);
  const [weekOpen, setWeekOpen] = useState<false | "link" | "card">(false);
  /** The reminder has brought them to their week, so the card with the same words has nothing to add. */
  const [weekSeen, setWeekSeen] = useState(false);
  /** The meal they just said was something else, until the next thing they do: a short phone offers Undo for it under the date. */
  const [justAte, setJustAte] = useState<MealSlot | null>(null);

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
  const resizedNote = offPlanNote(day, targets.calorieTarget, extraKcal);
  const dayNote = resizedNote ?? swapDayNote(day, targets.calorieTarget, targets.proteinFloorG);
  const offPlan = offPlanSlots(state, day);
  const hour = useMealHour(app.today);
  // After some time away it is another part of the day, or another day: a meal opened before that no longer stays in front.
  const partOfDay = `${app.today}|${hour === null ? "" : slotAt(hour)}`;
  const [lookedAt, setLookedAt] = useState(partOfDay);
  if (lookedAt !== partOfDay) {
    setLookedAt(partOfDay);
    setOpened(null);
    setJustAte(null);
  }
  /** The meal the card shows by itself. */
  const next = mealNow(day, past || viewed !== null ? null : hour);
  const focus = opened ? day.meals.find((m) => m.slot === opened) : next;
  const portions = dayPortions(day, targets.calorieTarget, targets.proteinFloorG);
  const checklist = dayChecklist(day, log);
  const hasCompletedDay = plan.some((d) => d.date <= app.today && dayChecklist(d, logs[d.date]).complete);

  const done = dayDone(state, day, app.today);
  const pairOn = (slot: MealSlot) => pairSplit(plan, day, slot, (date) => targetsOn(state, date), CALORIE_FLOOR[profile.sex]);
  const tableAt = (m: PlannedMeal) => tableOn(state, app.household, day, m, portions[m.slot].portion, pairOn(m.slot)?.savedPortion);
  // One question at a time, and only until it is answered.
  const asksHousehold = !past && !isDemo(state) && !isFilming(state) && !state.settings.householdAsked && !state.household && !state.sharedDinners;

  // A reminder about food to use opens the swap it suggests, once, unless that meal is eaten by now.
  useEffect(() => {
    // Kept alive by the tab pager, this can run while the address still names the tab being left.
    if (window.location.pathname !== "/today") return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("week")) {
      url.searchParams.delete("week");
      window.history.replaceState(null, "", url);
      setWeekOpen("link");
      setWeekSeen(true);
      writeWeekCard(app.today);
    }
    const slot = url.searchParams.get("swap");
    if (!slot) return;
    url.searchParams.delete("swap");
    window.history.replaceState(null, "", url);
    const meal = day.meals.find((m) => m.slot === slot);
    if (meal && !meal.eaten) setSwapping(meal.slot);
  }, [day, app.today]);

  // Only for something they just did: not when a finished day opens, or arrives from another device.
  const acted = useRef(false);
  /** The second tap of a double tap must not mark the next meal, whose button takes the same spot. */
  const sameSpot = useRef(createSameSpotGuard());
  const before = useRef({ date: day.date, complete: checklist.complete });
  useEffect(() => {
    const was = before.current;
    before.current = { date: day.date, complete: checklist.complete };
    if (!acted.current || was.date !== day.date || was.complete || !checklist.complete || day.date !== app.today || cheered === day.date) return;
    cheered = day.date;
    const canShare = !isDemo(state) && !isFilming(state) && !demoSessionActive();
    toast(`Day ${day.dayNumber} complete.`, canShare ? { actionLabel: "Share", onAction: openShareToday } : undefined, { durationMs: 4000 });
  }, [app.today, checklist.complete, day, state, toast]);

  // Some taps take their own button off the screen, like marking a meal eaten. Whoever was on it goes on at the
  // element with this id, usually the next meal.
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    (document.getElementById(id) ?? document.getElementById("meals"))?.focus({ preventScroll: true });
  });

  // A row was tapped: bring its card into view, once the page has settled around it. Not when it is in view already.
  const showCard = useRef(false);
  useEffect(() => {
    if (!showCard.current) return;
    showCard.current = false;
    const meals = document.getElementById("meals");
    if (!meals || !cardIsAbove(meals.getBoundingClientRect().top, topBarBottom())) return;
    meals.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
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
    // The heading of the meal on the card is on its way out when that is the one put back, so then the section is safer.
    refocus.current = slot === focus?.slot ? "meals" : MEAL_HEADING_ID;
    app.undoOffPlan(day.date, slot);
    setOpened(null);
    setJustAte(null);
    toast(`Your planned ${SLOT_LABEL[slot].toLowerCase()} is back.`);
  }

  function toggleEaten(slot: MealSlot) {
    const eaten = !day.meals.find((m) => m.slot === slot)?.eaten;
    acted.current = true;
    refocus.current = MEAL_HEADING_ID;
    app.toggleEaten(day.date, slot);
    setOpened(null);
    setJustAte(null);
    setSaid(`${SLOT_LABEL[slot]} ${eaten ? "eaten" : "not eaten"}, ${checklist.mealsEaten + (eaten ? 1 : -1)} of ${checklist.mealsTotal}`);
  }

  function saveWeight(weightKg: number | undefined) {
    const saved = log?.weightKg;
    app.setWeight(day.date, weightKg);
    // The first save needs no Undo: the card itself now offers Remove, right where a taller, slower toast would sit.
    if (weightKg !== undefined && saved === undefined) return toast("Weigh-in saved.");
    toast(weightKg === undefined ? "Weigh-in removed." : "Weigh-in saved.", { actionLabel: "Undo", onAction: () => app.setWeight(day.date, saved) });
  }

  const dinner = past ? null : dinnerLine(day, focus?.slot);

  return (
    <>
      <StreakHeader
        day={day}
        currentDay={currentDay}
        finished={finished}
        followed={daysFollowed(state)}
        onChangeDay={(n) => { setViewed(n === currentDay ? null : n); setOpened(null); setJustAte(null); }}
      >
        {dinner && (justAte && offPlan.includes(justAte)
          ? <UndoLine slot={justAte} onUndo={() => undoOffPlan(justAte)} />
          : <DinnerPreview {...dinner} onOpen={() => { setOpened("dinner"); refocus.current = MEAL_HEADING_ID; }} onBack={next && next.slot !== "dinner" ? () => setOpened(null) : undefined} />)}
      </StreakHeader>
      <p role="status" className="sr-only">{said}</p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:gap-x-6">
        <div className="space-y-4">
          {done?.title && <DayDoneBanner done={done} />}
          {finished && isDemo(state) && (
            <Card className={`space-y-3 text-center ${CARD_PAD}`}>
              <p className="card-title">Day 30 of 30 · Plan complete</p>
              <p className="text-sm text-muted">Your weigh-in history carries over.</p>
              <Button onClick={startOver}>Restart the demo</Button>
            </Card>
          )}
          {newTargets && <NewTargetsCard targets={newTargets} units={profile.units} onDone={app.seenNewTargets} />}
          {checkIn && <CheckInCard checkIn={checkIn} onAnswer={answerCheckIn} />}

          {/* The meal comes first: nothing that arrives late or changes size sits above Mark Eaten. */}
          <section id="meals" tabIndex={-1} className="flex flex-col gap-3 outline-none" aria-labelledby="meals-heading">
            <h2 id="meals-heading" className="sr-only">Meals</h2>
            {/* Where the card was, so a card that is opened takes its place and nothing moves under a finger. */}
            {!focus && done && !done.title && <DayDoneBanner done={done} />}
            {focus && (
              <MealCard
                key={`${day.date}-${focus.slot}`}
                planned={focus}
                note={day.date >= app.today && dislikesOnPlate(focus, state.foodDislikes).length > 0 ? <DislikedMealNote planned={focus} state={state} /> : <UseSoonNote foods={bestSoon(state, day.date, focus.slot, app.today)} />}
                size={portions[focus.slot]}
                table={tableAt(focus)}
                dayAdjusted={!!resizedNote}
                slotBudgetKcal={slotBudget(day, focus.slot, targets.calorieTarget)}
                pair={pairOn(focus.slot)}
                eater={{ dislikes: state.foodDislikes, diet: profile.dietPreference }}
                onSwap={past ? undefined : () => { setOpened(focus.slot); setSwapping(focus.slot); }}
                onToggleEaten={() => { if (sameSpot.current.tap(`${day.date}-${focus.slot}`, !focus.eaten)) toggleEaten(focus.slot); }}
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
            <div className={`surface-card rounded-card ${CARD_INSET}`}>
              <ul className="divide-y divide-line">
                {day.meals.filter((m) => m !== focus).map((m) => (
                  <MealRow
                    key={m.slot}
                    planned={m}
                    table={tableAt(m)}
                    note={day.date >= app.today ? dislikesOnPlate(m, state.foodDislikes).length > 0 ? <DislikedMealNote planned={m} state={state} action={false} /> : <UseSoonNote foods={bestSoon(state, day.date, m.slot, app.today)} /> : undefined}
                    onOpen={() => { setOpened(m.slot); setJustAte(null); showCard.current = true; refocus.current = MEAL_HEADING_ID; }}
                    onToggleEaten={() => toggleEaten(m.slot)}
                    onUndo={offPlan.includes(m.slot) ? () => undoOffPlan(m.slot) : undefined}
                  />
                ))}
              </ul>
              {!past && (
                <MealsViewLink view="out" className="flex min-h-11 items-center justify-between gap-2 border-t border-line text-sm font-semibold text-link">
                  Eating out?
                  <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-muted" aria-hidden />
                </MealsViewLink>
              )}
            </div>
            {/* Below the meals, so a note or an Undo row never moves the card above. */}
            {offPlan.map((slot) => (
              <div key={slot} className="flex min-h-11 items-center justify-between gap-3 rounded-inner border border-line bg-surface py-1 pl-4 pr-1 min-[360px]:pl-5">
                <p className="text-sm">You ate something else for {SLOT_LABEL[slot].toLowerCase()}.</p>
                <button type="button" onClick={() => undoOffPlan(slot)} aria-label={`Undo: put your planned ${SLOT_LABEL[slot].toLowerCase()} back`} className="min-h-11 shrink-0 rounded-full px-4 text-body-sm font-semibold text-action">Undo</button>
              </div>
            ))}
            {dayNote && <p className={`${CARD_INSET} text-sm text-muted`}>{dayNote}</p>}
            {thaw && <p className={`${CARD_INSET} text-sm text-muted`}>Move the {listed(thaw.foods)} from the freezer to the fridge today, for tomorrow&apos;s {thaw.meal}.</p>}
          </section>

          <DailyChecklist rows={checklistRows(checklist, log, targets, profile.units)} footer={past ? undefined : paceLine(checklist, logs, app.today, profile.units)} />
          {HOUSEHOLD_NOTICE.existingUsers && <HouseholdNotice />}
          {asksHousehold && <HouseholdAsk />}
          {!past && !asksHousehold && !isDemo(state) && !isFilming(state) && <NextStepCard firstDayDone={hasCompletedDay || currentDay > 1} onSeeWeek={!weekSeen && currentDay > 1 && plan.filter((d) => d.date > app.today).length >= WEEK_CARD_DAYS ? () => setWeekOpen("card") : undefined} />}
          <TodayMacros dayName={past ? weekdayOf(day.date) : undefined} day={day} calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} extraFoods={log?.extraFoods} />
          {(log?.extraFoods?.length ?? 0) > 0 && (
            <Card className={`space-y-2 ${CARD_PAD}`}>
              <p id="logged-foods" tabIndex={-1} className="text-sm font-semibold outline-none">Logged foods</p>
              <ul className="divide-y divide-line">
                {log!.extraFoods!.map((food, i) => (
                  <li key={food.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span id={`logged-food-${i}`} className="block truncate font-medium">{food.name}</span>
                      <span className="block text-micro tabular-nums text-muted">{Math.round(food.calories)} kcal · {Math.round(food.proteinG)} g protein</span>
                    </span>
                    <button type="button" id={`logged-food-${i}-remove`} aria-labelledby={`logged-food-${i}-remove logged-food-${i}`} className="min-h-11 min-w-11 text-sm font-semibold text-muted" onClick={() => { refocus.current = "logged-foods"; app.removeLoggedFood(day.date, food.id); }}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* What counts toward the day comes before what is optional. On a desktop this is the right-hand column. */}
        <div className="space-y-4 lg:row-span-2">
          <StepsCard
            steps={log?.steps}
            target={targets.stepTarget}
            done={checklist.stepsDone}
            isToday={!past}
            onChange={(steps) => { acted.current = true; app.setSteps(day.date, steps); }}
            onToggleDone={() => { acted.current = true; app.toggleStepsDone(day.date); }}
          />
          <WeighInCard key={day.date} weightKg={log?.weightKg} units={profile.units} heightCm={profile.heightCm} lastKg={lastWeightKg(logs, day.date) ?? profile.startWeightKg} onSave={saveWeight} onRemove={() => saveWeight(undefined)} />
          <p className="text-center text-caption tabular-nums text-muted">
            Target {targets.calorieTarget.toLocaleString("en-US")} kcal · Protein {targets.proteinFloorG} g+ · Steps {targets.stepTarget.toLocaleString("en-US")}
          </p>
          <WhyThisNumber targets={targets} profile={profile} className="!mt-0" />
          {/* Here, not in a block of its own, so a desktop's two columns end near the same height. A phone reads them in this order anyway. */}
          <OptionalExtras date={day.date} dayNumber={day.dayNumber} onSaid={setSaid} />
        </div>

        {!isDemo(state) && <div className="empty:hidden lg:col-start-1"><ClipboardOffer /></div>}
      </div>

      {pickingFor && <OffPlanSheet state={state} date={day.date} slot={pickingFor} onAte={() => setJustAte(pickingFor)} onClose={() => { setPickingFor(null); setOpened(null); refocus.current = MEAL_HEADING_ID; }} />}
      {weekOpen && <WeekSheet plan={plan} today={app.today} onClose={() => { if (weekOpen === "card") refocus.current = "today-totals"; setWeekOpen(false); }} />}
      {swapping && <SwapMealSheet date={day.date} slot={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}

/** The weigh-in before a date. */
const lastWeightKg = (logs: Record<string, DailyLog>, date: string): number | undefined =>
  Object.values(logs).filter((l) => l.date < date && l.weightKg !== undefined).sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg;

/** Only when it matters: food in this meal that is best used by tomorrow. */
function UseSoonNote({ foods }: { foods: string[] }) {
  if (!foods.length) return null;
  return <span className="mt-0.5 block text-caption text-streak-dark">Use soon: {listed(foods)}. {DATES_NOTE}</span>;
}

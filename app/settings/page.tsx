"use client";

import { Check, ChevronDown, ChevronRight, User } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccountActions } from "@/components/account/AccountActions";
import { ChangePassword } from "@/components/account/ChangePassword";
import { DownloadData } from "@/components/account/DownloadData";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AppScreen } from "@/components/layout/AppScreen";
import { PacePicker } from "@/components/plan/PacePicker";
import { useInstall } from "@/components/pwa/InstallProvider";
import { PushNotifications } from "@/components/settings/PushNotifications";
import type { ReadyState } from "@/components/layout/AppScreen";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { InsightsSwitch } from "@/components/insights/lazy";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { SwitchRow } from "@/components/ui/Switch";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet, SheetError } from "@/components/ui/Sheet";
import { failureText, NEEDS_LIKES, useToast } from "@/components/ui/Toast";
import { calcTargets, effectivePace, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { latestWeightKg, resolveWaterTargetOz, roundWaterTargetOz, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "@/lib/logic/water";
import { WORKOUT_MODE_LABELS, WORKOUT_MODES } from "@/lib/logic/workouts";
import { shortBuildId } from "@/lib/buildId";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { isPaywallEnabled } from "@/lib/flags";
import { householdSize } from "@/lib/household";
import { demoSessionActive } from "@/lib/demoSession";
import { useApp, useSyncStatus } from "@/lib/store";
import { formatSyncAge } from "@/lib/syncLabel";
import { EATING_STYLES } from "@/lib/eatingStyle";
import type { DietPreference, Pace } from "@/lib/types";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import { accountBadge, emailParts, foldScroll, lastGoodWeights, planWeightBlock, weightToSave, wholeRowShift, type PlanField } from "@/components/settings/settingsView";
import { formatWeight, fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

const row = "flex min-h-[52px] items-center justify-between gap-3 px-4 py-3";
/** The keyboard ring is drawn inside the row, with the card's own corners, so the card never clips it. */
const ringInside = "focus-visible:rounded-card focus-visible:outline-offset-[-3px]";
/** Every row that does something answers a touch the same way. */
const press = `transition-colors duration-press active:bg-inset lg:hover:bg-inset ${ringInside}`;
const actionRow = `${row} ${press} w-full text-left font-semibold text-action`;
const tapRow = `${row} ${press} w-full text-left`;
const divided = "divide-y divide-line";
/** The ring is drawn inside the button, so the choice is not told by color alone and nothing changes size. */
const chosenLook = "bg-pale text-link shadow-[inset_0_0_0_1.5px_rgb(var(--action))]";

/** A titled card of rows. Every part of Settings is one of these. */
function SettingsGroup({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 font-sans text-caption font-semibold tracking-normal text-muted">{title}</h2>
      <div className={`surface-card overflow-hidden rounded-card supports-[overflow:clip]:overflow-clip ${divided} ${className}`}>{children}</div>
    </section>
  );
}

/** Holds a row's place while the account loads, so nothing below it moves. With no answer from the server, online or not, it says which row it is. */
const RowHold = ({ unanswered, label }: { unanswered: boolean; label: string }) => unanswered ? (
  <div className={`${row} text-muted`}>
    <span>{label}</span>
    <span className="text-sm">Try later</span>
  </div>
) : (
  <div className={row} aria-hidden>
    <span className="h-4 w-36 animate-pulse rounded-full bg-line/70 motion-reduce:animate-none" />
  </div>
);

/** The same touch answer for the rows that account components draw themselves. */
const pressInside = "[&>button]:transition-colors [&>button]:duration-press [&>button:active]:bg-inset lg:[&>button:hover]:bg-inset [&>button:focus-visible]:rounded-card [&>button:focus-visible]:outline-offset-[-3px]";
/** The support address stays with its full stop when the line wraps, and keeps a tall touch area. */
const subscriptionFit = "[&_p>a]:inline [&_p>a]:py-3.5 [&>a:active]:bg-inset [&>button:active]:bg-inset [&>div>button:active]:bg-inset [&>a:focus-visible]:rounded-card [&>a:focus-visible]:outline-offset-[-3px] [&>button:focus-visible]:rounded-card [&>button:focus-visible]:outline-offset-[-3px] [&>div>button:focus-visible]:rounded-card [&>div>button:focus-visible]:outline-offset-[-3px]";

/** An open fold keeps its heading in reach under the top bar, however long it is. The line under it is drawn as a shadow so it travels along. */
const heldHeading = "sticky top-[calc(57px+env(safe-area-inset-top))] z-10 bg-surface shadow-[0_1px_0_rgb(var(--line))]";

function LastSynced({ localOnly }: { localOnly: boolean }) {
  const { lastSyncedAt, syncPending } = useSyncStatus();
  return syncPending ? "Not yet" : lastSyncedAt ? formatSyncAge(lastSyncedAt) : localOnly ? "Stays on this device" : "Not yet";
}

function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  const inner = <>{children}<ChevronRight size={18} className="shrink-0 text-muted" aria-hidden /></>;
  return href.startsWith("mailto:")
    ? <a href={href} className={`${row} ${press} font-semibold`}>{inner}</a>
    : <Link href={href} className={`${row} ${press} font-semibold`}>{inner}</Link>;
}

function SettingsFold({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id?: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  // Once it has opened, bring it clear of the top bar and the tab bar.
  useEffect(() => {
    const opened = open && !wasOpen.current;
    const closed = !open && wasOpen.current;
    wasOpen.current = open;
    // Closed from far down a long fold: its heading was held under the top bar, so keep it there.
    if (closed && box.current && box.current.getBoundingClientRect().top < 57) box.current.scrollIntoView({ block: "start" });
    if (!opened) return;
    const timer = window.setTimeout(() => {
      const el = box.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const bottom = window.innerHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0);
      const block = foldScroll(rect.top, rect.bottom, 76, bottom);
      if (block) el.scrollIntoView({ block, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 340);
    return () => window.clearTimeout(timer);
  }, [open]);
  return (
    <div ref={box} id={id} className="scroll-mt-2">
      <h3 className={`font-sans text-base tracking-normal ${open ? heldHeading : ""}`}>
        <button type="button" aria-expanded={open} onClick={onToggle} className={tapRow}>
          <span className="min-w-0">
            <span className="block font-semibold">{title}</span>
            {/* Each fact stays whole when the line wraps, so a number never parts from its unit. */}
            <span className="block text-pretty text-sm font-normal text-muted">
              {summary.split(" · ").map((fact, i, all) => <span key={i}><span className={fact.length < 24 ? "whitespace-nowrap" : undefined}>{fact}{i < all.length - 1 && " ·"}</span>{" "}</span>)}
            </span>
          </span>
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h3>
      <Collapse open={open}>{children}</Collapse>
    </div>
  );
}

export default function SettingsPage() {
  return <AppScreen>{(state) => <Settings state={state} />}</AppScreen>;
}

function Settings({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { installed, openGuide, warmGuide } = useInstall();
  const { profile } = state;
  const demo = isDemo(state);
  const filming = isFilming(state);
  const quizDemo = demoSessionActive();
  const localOnly = demo || filming || quizDemo;
  const units = profile.units;

  const shownWeight = String(Number(toDisplayWeight(profile.startWeightKg, units).toFixed(units === "metric" ? 2 : 1)));
  const shownGoal = String(Number(toDisplayWeight(profile.goalWeightKg, units).toFixed(units === "metric" ? 2 : 1)));
  const [weight, setWeight] = useState(shownWeight);
  const [goal, setGoal] = useState(shownGoal);
  const [weightFocused, setWeightFocused] = useState(false);
  const [goalFocused, setGoalFocused] = useState(false);
  const [weightTouched, setWeightTouched] = useState(false);
  const [goalTouched, setGoalTouched] = useState(false);
  const [pace, setPace] = useState<Pace>(effectivePace(profile));
  const [meals, setMeals] = useState<"2" | "3">(profile.mealsPerDay === 2 ? "2" : "3");
  const [diet, setDiet] = useState<DietPreference>(profile.dietPreference);
  const [quick, setQuick] = useState(!!profile.quickMeals);
  const [steps, setSteps] = useState(String(profile.dailyStepTarget ?? state.targets.stepTarget));
  const suggestedWater = resolveWaterTargetOz(null, latestWeightKg(state.logs, profile.startWeightKg, app.today));
  const [waterTarget, setWaterTarget] = useState(String(state.waterTargetOz ?? suggestedWater));
  // The field shows what was typed, as it was typed: rebuilt from ounces, "9." would lose its point and 9.5 would become 95.
  // It counts only in the unit it was typed in, because another device can change the unit.
  const [waterTyped, setWaterTyped] = useState<{ text: string; unit: typeof state.waterUnit } | null>(null);
  const [dislikes, setDislikes] = useState(state.foodDislikes);
  const [likes, setLikes] = useState(state.foodLikes);
  const [busy, setBusy] = useState(false);
  const [planOpen, setPlanOpen] = useState<PlanField | null>(null);
  const planShown = useRef(false);
  useEffect(() => { planShown.current = planOpen !== null; }, [planOpen]);
  const [planError, setPlanError] = useState<string | null>(null);
  const [openFold, setOpenFold] = useState<"plan" | "food" | "water" | "notes" | null>(null);
  // Said next to the water buttons, where it covers nothing, instead of in a toast over the controls below.
  const [waterNote, setWaterNote] = useState<string | null>(null);
  const waterNoteTimer = useRef<number | undefined>(undefined);
  const waterNoteBox = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.clearTimeout(waterNoteTimer.current), []);
  function sayWater(text: string) {
    setWaterNote(text);
    window.clearTimeout(waterNoteTimer.current);
    waterNoteTimer.current = window.setTimeout(() => setWaterNote(null), 2600);
    // On a short phone the line can sit under the tab bar: bring it just into view, and move nothing otherwise.
    requestAnimationFrame(() => waterNoteBox.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }
  // "Choose which and when" on Today comes straight here.
  useEffect(() => {
    if (window.location.hash !== "#reminders") return;
    setOpenFold("notes");
    document.getElementById("reminders")?.scrollIntoView({ block: "start" });
  }, []);

  const weightLiveError =
    quizWeightTooLowError(weight, units, profile.heightCm, true, "current") ?? quizWeightError(weight, units, true);
  const goalLiveError =
    quizWeightTooLowError(goal, units, profile.heightCm, true, "goal") ?? quizWeightError(goal, units, true);
  const weightBlock = planWeightBlock({ text: weight, error: weightLiveError }, { text: goal, error: goalLiveError }, parseNumber);
  // While a weight is wrong or half typed, the preview and the paces stay on the last good pair.
  const [heldWeights, setHeldWeights] = useState({ weight: shownWeight, goal: shownGoal });
  const goodWeights = lastGoodWeights(heldWeights, { weight, goal }, weightBlock !== null);
  if (goodWeights !== heldWeights) setHeldWeights(goodWeights);
  const toKg = (shown: number) => fromDisplayWeight(shown, units);
  const startWeightKg = weightToSave(goodWeights.weight, shownWeight, profile.startWeightKg, toKg, parseNumber) ?? profile.startWeightKg;
  const goalWeightKg = weightToSave(goodWeights.goal, shownGoal, profile.goalWeightKg, toKg, parseNumber) ?? profile.goalWeightKg;

  const preview = useMemo(() => {
    const dailyStepTarget = parseNumber(steps) ?? state.targets.stepTarget;
    return calcTargets({
      sex: profile.sex,
      age: profile.age,
      heightCm: profile.heightCm,
      startWeightKg,
      goalWeightKg,
      activityLevel: profile.activityLevel,
      pace,
      dailyStepTarget,
    });
  }, [goalWeightKg, pace, profile, startWeightKg, state.targets.stepTarget, steps]);

  const weightError = !weightFocused && weightTouched ? weightLiveError : null;
  const goalError = !goalFocused && goalTouched ? goalLiveError : null;

  /** Bring one part of the sheet to the top of the view, starting on a whole row. */
  function showPlanField(field: PlanField, focus = true) {
    const part = document.querySelector<HTMLElement>(`[data-plan-field="${field}"]`);
    const sheet = part?.closest("dialog");
    if (!part || !sheet) return;
    part.scrollIntoView({ block: "start" });
    // Near the end the sheet cannot scroll that far, so the top of the view would cut through a row.
    const edge = (sheet.querySelector("[data-sheet-head]")?.getBoundingClientRect().bottom ?? 0) + 16;
    const rows = [...sheet.querySelectorAll<HTMLElement>("[data-plan-row]")].map((el) => el.getBoundingClientRect());
    sheet.scrollTop -= wholeRowShift(rows, edge);
    if (focus) part.querySelector<HTMLElement>("input, [aria-checked=true]")?.focus({ preventScroll: true });
  }
  // The sheet opens at the row that was tapped.
  useEffect(() => {
    if (!planOpen) return;
    const frame = requestAnimationFrame(() => showPlanField(planOpen));
    return () => cancelAnimationFrame(frame);
  }, [planOpen]);

  async function savePlan() {
    const start = weightToSave(weight, shownWeight, profile.startWeightKg, (n) => fromDisplayWeight(n, units), parseNumber);
    const nextGoal = weightToSave(goal, shownGoal, profile.goalWeightKg, (n) => fromDisplayWeight(n, units), parseNumber);
    const stepTarget = parseNumber(steps);
    setWeightTouched(true);
    setGoalTouched(true);
    // The button stays live, so a tap always answers: the reason shows next to it, and the field that needs fixing comes into view.
    if (weightBlock) {
      // One message for one mistake: the field says what is wrong, and the line by the button is only for a field with nothing to say.
      setPlanError(weightBlock.needsMessage ? "Check the numbers and try again." : null);
      // A field keeps its own message back while it is being typed in. On a phone the tap leaves the cursor there.
      if (document.activeElement instanceof HTMLElement && document.activeElement.matches("input")) document.activeElement.blur();
      const field = weightBlock.field;
      // Two frames: the message has to be on the page before the sheet scrolls to it.
      requestAnimationFrame(() => requestAnimationFrame(() => showPlanField(field, false)));
      return;
    }
    if (start === null || nextGoal === null || stepTarget === null) return setPlanError("Check the numbers and try again.");
    setBusy(true);
    setPlanError(null);
    const failure = await app.updatePlanSettings({
      startWeightKg: start,
      goalWeightKg: nextGoal,
      pace,
      mealsPerDay: meals === "2" ? 2 : 3,
      dietPreference: diet,
      quickMeals: quick || undefined,
      dailyStepTarget: Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(stepTarget))),
    });
    setBusy(false);
    // Closed before the answer came: a message inside the sheet would never be seen.
    if (failure) return planShown.current ? setPlanError(failureText(failure)) : toast(failureText(failure));
    setPlanOpen(null);
    toast("Saved · Plan updated");
  }

  /** Opens on what is saved, so anything typed and then abandoned is gone. */
  function openPlan(field: PlanField) {
    setWeight(shownWeight);
    setGoal(shownGoal);
    setHeldWeights({ weight: shownWeight, goal: shownGoal });
    setWeightFocused(false);
    setGoalFocused(false);
    setWeightTouched(false);
    setGoalTouched(false);
    setPace(effectivePace(profile));
    setMeals(profile.mealsPerDay === 2 ? "2" : "3");
    setDiet(profile.dietPreference);
    setQuick(!!profile.quickMeals);
    setSteps(String(profile.dailyStepTarget ?? state.targets.stepTarget));
    setPlanError(null);
    setPlanOpen(field);
  }

  const savePrefs = useCallback(async (next: { dislikes: string[]; likes: string[] }) => {
    setBusy(true);
    const failure = await app.saveFoodPrefs(next.dislikes, next.likes);
    setBusy(false);
    // Pref regen failures stay silent: picks are already saved, and the current plan stays intact.
    if (failure) return;
    toast("Saved · Plan updated");
  }, [app, toast]);

  // Until the session is known, the account card and its rows hold their places instead of guessing.
  const accountPending = !localOnly && !app.sessionKnown;
  // Asked, and no usable answer came: no connection, or the server could not say. The store asks again later.
  const accountUnanswered = accountPending && app.checked;
  const badge = accountBadge(app.accountEmail, localOnly, accountPending);
  const status = filming ? "Filming mode" : demo || quizDemo ? "Demo mode" : accountUnanswered ? "Your account" : app.accountEmail ? "Signed in" : "This device";
  const [emailName, emailHost] = emailParts(app.accountEmail ?? "");
  const prefSummary = `${dislikes.length} to avoid · ${likes.length} liked`;

  return (
    <>
      <h1 className="screen-title">Settings</h1>

      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <Card className="flex items-center gap-3 lg:col-span-2">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
          {badge === "person" ? <User size={22} strokeWidth={1.75} /> : badge}
        </span>
        <div className="min-w-0 flex-1">
          {accountPending && !accountUnanswered
            ? <p className="py-1" aria-hidden><span className="block h-4 w-40 max-w-full animate-pulse rounded-full bg-line/70 motion-reduce:animate-none" /></p>
            : app.accountEmail && !localOnly
              ? <p className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere]">{emailName}<wbr />{emailHost}</p>
              : <p className="truncate font-semibold">{status}</p>}
          {/* On the narrowest phones the two facts take a line each, so no separator is left hanging. */}
          <p className="text-sm text-muted">
            <span className="block min-[360px]:inline">{!isPaywallEnabled() && state.access === "paid" ? "Free access" : state.access === "paid" ? "Plan active" : "EasyLean"}</span>
            <span className="hidden min-[360px]:inline"> · </span>
            <span className="block whitespace-nowrap tabular-nums min-[360px]:inline">{formatWeight(profile.startWeightKg, units)} → {formatWeight(profile.goalWeightKg, units)}</span>
          </p>
        </div>
      </Card>

      <div className="space-y-4">
      <SettingsGroup title="Your plan">
        <SettingsFold
          title="Plan & Targets"
          summary={`${state.targets.calorieTarget.toLocaleString("en-US")} kcal · ${state.targets.proteinFloorG} g protein · ${(profile.dailyStepTarget ?? state.targets.stepTarget).toLocaleString("en-US")} steps`}
          open={openFold === "plan"}
          onToggle={() => setOpenFold((cur) => (cur === "plan" ? null : "plan"))}
        >
          <div className={divided}>
            <button type="button" className={tapRow} onClick={() => openPlan("weight")}>
              <span>Current weight</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {formatWeight(profile.startWeightKg, units)}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <button type="button" className={tapRow} onClick={() => openPlan("goal")}>
              <span>Goal weight</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {formatWeight(profile.goalWeightKg, units)}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <button type="button" className={tapRow} onClick={() => openPlan("steps")}>
              <span>Step goal</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {(profile.dailyStepTarget ?? state.targets.stepTarget).toLocaleString("en-US")}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <button type="button" className={tapRow} onClick={() => openPlan("meals")}>
              <span>Meals per day</span>
              <span className="flex items-center gap-1 text-muted">
                {profile.mealsPerDay === 2 ? "2 + snack" : "3 + snack"}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <div className={row}>
              <span className="text-muted">Calories</span>
              <span className="tabular-nums text-muted">{state.targets.calorieTarget.toLocaleString("en-US")} kcal</span>
            </div>
            <div className={row}>
              <span className="text-muted">Protein floor</span>
              <span className="tabular-nums text-muted">{state.targets.proteinFloorG} g</span>
            </div>
          </div>
        </SettingsFold>

        <SettingsFold
          title="Water & Workouts"
          summary={`${state.waterUnit === "cups" ? `${Number(((state.waterTargetOz ?? suggestedWater) / 8).toFixed(1))} cups` : `${state.waterTargetOz ?? suggestedWater} oz`} · ${WORKOUT_MODE_LABELS[state.workoutMode]}`}
          open={openFold === "water"}
          onToggle={() => setOpenFold((cur) => (cur === "water" ? null : "water"))}
        >
          <div className="space-y-4 p-4">
            <div>
              <p className="font-semibold">Daily water target</p>
              <p className="mt-0.5 text-sm text-muted">
                Suggested <span className="tabular-nums">{state.waterUnit === "cups" ? `${suggestedWater / 8} cups` : `${suggestedWater} oz`}</span> from your weight. Optional. Skipping is always fine.
              </p>
            </div>
            <Segmented
              label="Water unit"
              options={[["oz", "oz"], ["cups", "cups"]]}
              value={state.waterUnit}
              onChange={(waterUnit) => app.setWaterPrefs({ waterUnit })}
            />
            <NumberField
              label="Daily target"
              unit={state.waterUnit === "cups" ? "cups" : "oz"}
              value={waterTyped?.unit === state.waterUnit ? waterTyped.text : waterTarget && state.waterUnit === "cups" ? String(Number(waterTarget) / 8) : waterTarget}
              onChange={(text) => {
                const n = parseNumber(text);
                setWaterTyped({ text, unit: state.waterUnit });
                setWaterTarget(n === null ? "" : String(Math.round(state.waterUnit === "cups" ? n * 8 : n)));
              }}
            />
            <div className="flex items-center gap-1">
              <Button
                data-keyboard-action=""
                variant="outline"
                size="md"
                className="min-w-0 flex-1 whitespace-nowrap !px-2"
                onClick={() => {
                  const next = roundWaterTargetOz(Number(waterTarget) || suggestedWater);
                  setWaterTyped(null);
                  setWaterTarget(String(next));
                  app.setWaterPrefs({ waterTargetOz: next });
                  sayWater("Water target saved.");
                }}
              >
                Save target
              </Button>
              <button
                type="button"
                className="min-h-11 shrink-0 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-action transition-colors duration-press active:bg-inset lg:hover:bg-inset"
                onClick={() => {
                  setWaterTyped(null);
                  setWaterTarget(String(suggestedWater));
                  app.setWaterPrefs({ waterTargetOz: null });
                  sayWater("Using the suggested target from your weight.");
                }}
              >
                Use suggested
              </button>
            </div>
            <div ref={waterNoteBox} className="min-h-8 min-[360px]:min-h-4">
              <p role="status" className={waterNote ? "flex items-start gap-1 text-xs font-medium text-ink" : "sr-only"}>
                {waterNote && <Check size={16} strokeWidth={2.75} className="shrink-0 text-action" aria-hidden />}
                {waterNote}
              </p>
              {!waterNote && (
                <p className="text-xs text-muted">
                  Targets stay between <span className="tabular-nums">{state.waterUnit === "cups" ? `${WATER_TARGET_MIN_OZ / 8} and ${WATER_TARGET_MAX_OZ / 8} cups` : `${WATER_TARGET_MIN_OZ} and ${WATER_TARGET_MAX_OZ} oz`}</span>.
                </p>
              )}
            </div>
            <div>
              <p id="workout-style-name" className="mb-1.5 text-sm font-medium">Default workout style</p>
              <div role="group" aria-labelledby="workout-style-name" className="grid grid-cols-2 gap-2">
                {WORKOUT_MODES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={state.workoutMode === id}
                    onClick={() => app.setWorkoutMode(id)}
                    className={`min-h-12 min-w-11 text-balance rounded-inner px-2 py-1.5 text-caption font-semibold leading-tight transition-transform duration-press active:scale-[0.978] ${state.workoutMode === id ? chosenLook : "btn-sheen border border-line text-ink"}`}
                  >
                    {/* Each word stays whole, and so does what is in brackets: "10-Min" never breaks at its hyphen. */}
                    {WORKOUT_MODE_LABELS[id].split(/ (?![^(]*\))/).flatMap((word, i) => [i ? " " : "", <span key={word} className="whitespace-nowrap">{word}</span>])}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </SettingsFold>

        <Link href="/household" className={`${row} active:bg-inset`}>
          <span className="min-w-0">
            <span className="block font-semibold">Household</span>
            <span className="block text-sm font-normal text-muted">{state.sharedDinners ? "Dinners shared with you" : householdSize(state) > 1 ? `Dinners for ${householdSize(state)}` : "Cook for 2 or more"}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
        </Link>

        <SettingsFold
          title="Food Preferences"
          summary={prefSummary}
          open={openFold === "food"}
          onToggle={() => setOpenFold((cur) => (cur === "food" ? null : "food"))}
        >
          <div className="p-4">
            <FoodPrefEditor
              dislikes={dislikes}
              likes={likes}
              autoSave
              onLocalWrite={({ dislikes: nextDislikes, likes: nextLikes }) => {
                app.writeFoodPrefs(nextDislikes, nextLikes);
              }}
              onAutoSave={savePrefs}
              onFlushPlan={() => {
                void app.flushFoodPrefPlan().then((failure) => {
                  if (failure === "needs_likes") toast(NEEDS_LIKES);
                });
              }}
              onPausePlan={() => app.pauseFoodPrefPlan()}
              onResumePlan={() => app.resumeFoodPrefPlan()}
              onFlushSync={() => app.flushSync({ keepalive: true })}
              onChange={({ dislikes: nextDislikes, likes: nextLikes }) => {
                setDislikes(nextDislikes);
                setLikes(nextLikes);
              }}
            />
          </div>
        </SettingsFold>

      </SettingsGroup>

      <SettingsGroup title="Reminders">
        <SettingsFold
          id="reminders"
          title="Notifications"
          summary="Tonight's dinner, your week, and when they arrive"
          open={openFold === "notes"}
          onToggle={() => setOpenFold((cur) => (cur === "notes" ? null : "notes"))}
        >
          <PushNotifications />
        </SettingsFold>
      </SettingsGroup>

      <SettingsGroup title="Account">
        <div className={row}>
          <span className="text-muted">Last synced</span>
          <span className="max-w-[58%] truncate text-right font-semibold">
            <LastSynced localOnly={localOnly} />
          </span>
        </div>
        {/* Always here in a browser tab, also for somebody who closed the card on Today. Gone once it runs from the icon. */}
        {installed === false && <button type="button" className={actionRow} onPointerDown={warmGuide} onClick={() => openGuide()}>Add to Home Screen</button>}
        {accountPending && <RowHold unanswered={accountUnanswered} label="Download my data" />}
        {accountPending && <RowHold unanswered={accountUnanswered} label="Set or change password" />}
        {!localOnly && app.accountEmail && (
          <>
            <DownloadData className={actionRow} />
            <ChangePassword email={app.accountEmail} className={actionRow} />
          </>
        )}
        {!localOnly && <LinkRow href="/account?from=settings">Account details</LinkRow>}
        {!localOnly && <div className={pressInside}><AccountActions showDelete={false} /></div>}
      </SettingsGroup>
      </div>

      <div className="space-y-4 lg:sticky lg:top-[72px] lg:self-start">

      <SettingsGroup title="Subscription" className={subscriptionFit}>
        <SubscriptionCard offline={localOnly} />
      </SettingsGroup>

      <SettingsGroup title="Legal & Support">
        <LinkRow href="/privacy">Privacy</LinkRow>
        <LinkRow href="/consumer-health-data">Consumer Health Data Privacy Policy</LinkRow>
        <InsightsSwitch className="px-4" />
        <LinkRow href="/terms">Terms</LinkRow>
        <LinkRow href="/refunds">Refunds</LinkRow>
        <LinkRow href="/support">Support</LinkRow>
        <LinkRow href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LinkRow>
        <div className="px-4 py-3">
          <Disclaimer />
        </div>
      </SettingsGroup>

      {!localOnly && (app.accountEmail || accountPending) && (
        <SettingsGroup title="Delete account">
          {accountPending ? <RowHold unanswered={accountUnanswered} label="Delete my account" /> : <div className={pressInside}><AccountActions showSignOut={false} /></div>}
        </SettingsGroup>
      )}

      <p className="px-1 pb-1 text-center text-micro text-muted">Build {shortBuildId()}</p>
      </div>
      </div>

      {planOpen && (
        <Sheet
          title="Edit your plan"
          onClose={() => setPlanOpen(null)}
          footer={
            <>
              <SheetError>{planError}</SheetError>
              <Button data-keyboard-action="" disabled={busy} onClick={savePlan}>{busy ? "Saving…" : "Save plan"}</Button>
            </>
          }
        >
          <div className="space-y-4">
            {/* A field that is wrong is marked on its own edge, and says why on one full line under the pair. */}
            <div data-plan-row="" className="grid grid-cols-2 gap-x-3 [&_input[aria-invalid=true]]:border-streak-dark [&_p[id$=error]]:sr-only">
              <div
                data-plan-field="weight"
                onFocus={() => setWeightFocused(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setWeightFocused(false);
                    setWeightTouched(true);
                  }
                }}
              >
                <NumberField label="Current weight" unit={weightUnit(units)} value={weight} onChange={(text) => { setWeight(text); setPlanError(null); }} error={weightError} />
              </div>
              <div
                data-plan-field="goal"
                onFocus={() => setGoalFocused(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setGoalFocused(false);
                    setGoalTouched(true);
                  }
                }}
              >
                <NumberField label="Goal weight" unit={weightUnit(units)} value={goal} onChange={(text) => { setGoal(text); setPlanError(null); }} error={goalError} />
              </div>
              {[...new Set([weightError, goalError])].map((text) => text && <p key={text} aria-hidden className="col-span-2 mt-1.5 text-pretty text-sm text-streak-dark">{text}</p>)}
            </div>
            <div data-plan-row="">
              <p className="mb-1.5 text-sm font-medium" aria-hidden>Pace</p>
              <PacePicker
              value={pace}
              onChange={setPace}
              body={{
                sex: profile.sex,
                age: profile.age,
                heightCm: profile.heightCm,
                startWeightKg,
                goalWeightKg,
                activityLevel: profile.activityLevel,
              }}
              />
            </div>
            <div data-plan-row="" data-plan-field="meals">
              <p className="mb-1.5 text-sm font-medium" aria-hidden>Meals per day</p>
              <Segmented label="Meals per day" options={[["2", "2 + snack"], ["3", "3 + snack"]]} value={meals} onChange={setMeals} />
            </div>
            <div data-plan-row="">
              <p id="eating-style-name" className="mb-1.5 text-sm font-medium">Eating style</p>
              <div role="group" aria-labelledby="eating-style-name" className="grid grid-cols-2 gap-2">
                {EATING_STYLES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={diet === option.id}
                    onClick={() => setDiet(option.id)}
                    className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold transition-transform duration-press active:scale-[0.978] ${diet === option.id ? chosenLook : "btn-sheen border border-line text-ink"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div data-plan-row="">
              <SwitchRow label="Quick meals only" checked={quick} onChange={setQuick} />
              <p className="text-xs text-muted">Microwave, no-cook, or about 20 minutes</p>
            </div>
            <div data-plan-row="" data-plan-field="steps">
              <NumberField whole label="Step goal" unit="steps" value={steps} onChange={(text) => setSteps(text.replace(/\D/g, "").slice(0, 6))} />
              <p className="mt-1.5 text-xs text-muted">
                Step goals stay between <span className="tabular-nums">{STEP_TARGET_MIN.toLocaleString("en-US")} and {STEP_TARGET_MAX.toLocaleString("en-US")}</span>.
              </p>
            </div>
            <div data-plan-row="" className="rounded-inner bg-pale px-4 py-3">
              <p className="text-sm font-semibold text-link">Live preview</p>
              <p className="mt-1 text-body-sm tabular-nums">
                {/* Each number stays with its unit when the line wraps. */}
                <span className="whitespace-nowrap">{preview.calorieTarget.toLocaleString("en-US")} kcal ·</span>{" "}
                <span className="whitespace-nowrap">{preview.proteinFloorG} g protein ·</span>{" "}
                <span className="whitespace-nowrap">{preview.stepTarget.toLocaleString("en-US")} steps</span>
              </p>
              <p className="mt-1 text-pretty text-xs text-muted">Protein floor uses 0.85 g per lb of the lower of your start and goal weight. It is never under 90&nbsp;g or over 210&nbsp;g.</p>
            </div>
          </div>
        </Sheet>
      )}

    </>
  );
}

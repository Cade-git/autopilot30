"use client";

import { ChevronDown, ChevronRight, User } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { AccountActions } from "@/components/account/AccountActions";
import { ChangePassword } from "@/components/account/ChangePassword";
import { DownloadData } from "@/components/account/DownloadData";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AppScreen } from "@/components/layout/AppScreen";
import { PacePicker } from "@/components/plan/PacePicker";
import { PushNotifications } from "@/components/settings/PushNotifications";
import type { ReadyState } from "@/components/layout/AppScreen";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { SwitchRow } from "@/components/ui/Switch";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet, SheetError } from "@/components/ui/Sheet";
import { failureText, NEEDS_LIKES, useToast } from "@/components/ui/Toast";
import { calcTargets, effectivePace, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { latestWeightKg, resolveWaterTargetOz, roundWaterTargetOz, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "@/lib/logic/water";
import { WORKOUT_MODE_LABELS, WORKOUT_MODES } from "@/lib/logic/workouts";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { shortBuildId } from "@/lib/buildId";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { isPaywallEnabled } from "@/lib/flags";
import { demoSessionActive } from "@/lib/demoSession";
import { useApp } from "@/lib/store";
import { formatSyncAge } from "@/lib/syncLabel";
import { EATING_STYLES } from "@/lib/eatingStyle";
import type { DietPreference, Pace } from "@/lib/types";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import { formatWeight, fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

const row = "flex min-h-[52px] items-center justify-between gap-3 px-4 py-3";
const actionRow = `${row} w-full text-left font-semibold text-action`;
const divided = "divide-y divide-line";

/** A titled card of rows. Every part of Settings is one of these. */
function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 font-sans text-[13px] font-semibold tracking-normal text-muted">{title}</h2>
      <div className={`surface-card overflow-hidden rounded-[22px] ${divided}`}>{children}</div>
    </section>
  );
}

function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  const inner = <>{children}<ChevronRight size={18} className="shrink-0 text-muted" aria-hidden /></>;
  return href.startsWith("mailto:")
    ? <a href={href} className={`${row} font-semibold`}>{inner}</a>
    : <Link href={href} className={`${row} font-semibold`}>{inner}</Link>;
}

function SettingsFold({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <h3 className="font-sans text-base tracking-normal">
        <button type="button" aria-expanded={open} onClick={onToggle} className={`${row} w-full text-left active:bg-inset`}>
          <span className="min-w-0">
            <span className="block font-semibold">{title}</span>
            <span className="block text-sm font-normal text-muted">{summary}</span>
          </span>
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h3>
      <Collapse open={open}><div className="border-t border-line">{children}</div></Collapse>
    </div>
  );
}

export default function SettingsPage() {
  return <AppScreen>{(state) => <Settings state={state} />}</AppScreen>;
}

function Settings({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { profile } = state;
  const demo = isDemo(state);
  const filming = isFilming(state);
  const quizDemo = demoSessionActive();
  const localOnly = demo || filming || quizDemo;
  const units = profile.units;

  const [weight, setWeight] = useState(String(Number(toDisplayWeight(profile.startWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
  const [goal, setGoal] = useState(String(Number(toDisplayWeight(profile.goalWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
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
  const [dislikes, setDislikes] = useState(state.foodDislikes);
  const [likes, setLikes] = useState(state.foodLikes);
  const [busy, setBusy] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [openFold, setOpenFold] = useState<"plan" | "food" | "water" | "notes" | null>(null);

  const preview = useMemo(() => {
    const startWeightKg = parseNumber(weight) === null ? profile.startWeightKg : fromDisplayWeight(parseNumber(weight)!, units);
    const goalWeightKg = parseNumber(goal) === null ? profile.goalWeightKg : fromDisplayWeight(parseNumber(goal)!, units);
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
  }, [diet, goal, meals, pace, profile, state.targets.stepTarget, steps, units, weight]);

  const weightLiveError =
    quizWeightTooLowError(weight, units, profile.heightCm, true, "current") ?? quizWeightError(weight, units, true);
  const goalLiveError =
    quizWeightTooLowError(goal, units, profile.heightCm, true, "goal") ?? quizWeightError(goal, units, true);
  const weightError = !weightFocused && weightTouched ? weightLiveError : null;
  const goalError = !goalFocused && goalTouched ? goalLiveError : null;
  const planWeightsOk = !weightLiveError && !goalLiveError && parseNumber(weight) !== null && parseNumber(goal) !== null;

  async function savePlan() {
    const start = parseNumber(weight);
    const nextGoal = parseNumber(goal);
    const stepTarget = parseNumber(steps);
    setWeightTouched(true);
    setGoalTouched(true);
    if (!planWeightsOk) return;
    if (start === null || nextGoal === null || stepTarget === null) return setPlanError("Check the numbers and try again.");
    setBusy(true);
    setPlanError(null);
    const failure = await app.updatePlanSettings({
      startWeightKg: fromDisplayWeight(start, units),
      goalWeightKg: fromDisplayWeight(nextGoal, units),
      pace,
      mealsPerDay: meals === "2" ? 2 : 3,
      dietPreference: diet,
      quickMeals: quick || undefined,
      dailyStepTarget: Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(stepTarget))),
    });
    setBusy(false);
    if (failure) return setPlanError(failureText(failure));
    setPlanOpen(false);
    toast("Saved · Plan updated");
  }

  function openPlan() {
    setPlanError(null);
    setPlanOpen(true);
  }

  const savePrefs = useCallback(async (next: { dislikes: string[]; likes: string[] }) => {
    setBusy(true);
    const failure = await app.saveFoodPrefs(next.dislikes, next.likes);
    setBusy(false);
    // Pref regen failures stay silent: picks are already saved, and the current plan stays intact.
    if (failure) return;
    toast("Saved · Plan updated");
  }, [app, toast]);

  const initial = (app.accountEmail?.[0] ?? "E").toUpperCase();
  const status = filming ? "Filming mode" : demo || quizDemo ? "Demo mode" : app.accountEmail ? "Signed in" : "This device";
  const prefSummary = `${likes.length} like${likes.length === 1 ? "" : "s"} · ${dislikes.length} dislike${dislikes.length === 1 ? "" : "s"}`;

  return (
    <>
      <h1 className="screen-title">Settings</h1>

      <Card className="flex items-center gap-3 rounded-[22px]">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
          {localOnly ? <User size={22} /> : initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{app.accountEmail && !localOnly ? app.accountEmail : status}</p>
          <p className="text-sm text-muted">
            {!isPaywallEnabled() && state.access === "paid" ? "Free access" : state.access === "paid" ? "Plan active" : "EasyLean"} · <span className="tabular-nums">{formatWeight(profile.startWeightKg, units)} → {formatWeight(profile.goalWeightKg, units)}</span>
          </p>
        </div>
      </Card>

      <SettingsGroup title="Your plan">
        <SettingsFold
          title="Plan & Targets"
          summary={`${state.targets.calorieTarget.toLocaleString("en-US")} kcal · ${state.targets.proteinFloorG} g protein · ${(profile.dailyStepTarget ?? state.targets.stepTarget).toLocaleString("en-US")} steps`}
          open={openFold === "plan"}
          onToggle={() => setOpenFold((cur) => (cur === "plan" ? null : "plan"))}
        >
          <div className={divided}>
            <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={openPlan}>
              <span>Current weight</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {formatWeight(profile.startWeightKg, units)}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={openPlan}>
              <span>Goal weight</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {formatWeight(profile.goalWeightKg, units)}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={openPlan}>
              <span>Step goal</span>
              <span className="flex items-center gap-1 tabular-nums text-muted">
                {(profile.dailyStepTarget ?? state.targets.stepTarget).toLocaleString("en-US")}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
            <div className={row}>
              <span>Calories</span>
              <span className="tabular-nums text-muted">{state.targets.calorieTarget.toLocaleString("en-US")} kcal</span>
            </div>
            <div className={row}>
              <span>Protein floor</span>
              <span className="tabular-nums text-muted">{state.targets.proteinFloorG} g</span>
            </div>
            <div className={row}>
              <span>Meals per day</span>
              <span className="text-muted">{profile.mealsPerDay === 2 ? "2 + snack" : "3 + snack"}</span>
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
                Suggested <span className="tabular-nums">{suggestedWater} oz</span> from your weight. Optional. Skipping never breaks your streak.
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
              value={state.waterUnit === "cups" ? String(Number(waterTarget) / 8) : waterTarget}
              onChange={(text) => {
                const n = Number(text);
                if (!Number.isFinite(n)) {
                  setWaterTarget(text);
                  return;
                }
                setWaterTarget(String(state.waterUnit === "cups" ? Math.round(n * 8) : Math.round(n)));
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                data-keyboard-action=""
                variant="outline"
                size="md"
                onClick={() => {
                  const next = roundWaterTargetOz(Number(waterTarget) || suggestedWater);
                  setWaterTarget(String(next));
                  app.setWaterPrefs({ waterTargetOz: next });
                  toast("Water target saved.");
                }}
              >
                Save target
              </Button>
              <Button
                variant="neutral"
                size="md"
                onClick={() => {
                  setWaterTarget(String(suggestedWater));
                  app.setWaterPrefs({ waterTargetOz: null });
                  toast("Using the suggested target from your weight.");
                }}
              >
                Use suggested
              </Button>
            </div>
            <p className="text-xs text-muted">
              Targets stay between <span className="tabular-nums">{state.waterUnit === "cups" ? `${WATER_TARGET_MIN_OZ / 8} and ${WATER_TARGET_MAX_OZ / 8} cups` : `${WATER_TARGET_MIN_OZ} and ${WATER_TARGET_MAX_OZ} oz`}</span>.
            </p>
            <div>
              <p className="mb-1.5 text-sm font-medium">Default workout style</p>
              <div className="grid grid-cols-2 gap-2">
                {WORKOUT_MODES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={state.workoutMode === id}
                    onClick={() => app.setWorkoutMode(id)}
                    className={`min-h-11 min-w-11 rounded-full px-3 text-[13px] font-semibold ${state.workoutMode === id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
                  >
                    {WORKOUT_MODE_LABELS[id]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </SettingsFold>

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

        <SettingsFold
          title="Notifications"
          summary="Morning plan, meals, streak, and hydration reminders"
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
            {app.syncPending ? "Not yet" : app.lastSyncedAt ? formatSyncAge(app.lastSyncedAt) : localOnly ? "Stays on this device" : "Not yet"}
          </span>
        </div>
        {!localOnly && app.accountEmail && (
          <>
            <DownloadData className={actionRow} />
            <ChangePassword email={app.accountEmail} className={actionRow} />
          </>
        )}
        {!localOnly && <LinkRow href="/account">Account details</LinkRow>}
        {!localOnly && <div><AccountActions subscribed={false} showDelete={false} /></div>}
      </SettingsGroup>

      <SettingsGroup title={isPaywallEnabled() ? "Billing & Refunds" : "Access"}>
        {isPaywallEnabled() ? (
          <>
            <div className="px-4 py-3 text-sm text-muted">{REFUND_PROMISE}</div>
            <Link href="/refunds" className={actionRow}>
              Refunds & cancellation
              <ChevronRight size={18} aria-hidden />
            </Link>
            {state.access === "paid" && !localOnly ? (
              <ManageSubscription className={actionRow} />
            ) : (
              <p className="px-4 py-3 text-sm text-muted">Billing tools appear here after you subscribe.</p>
            )}
          </>
        ) : (
          <p className="flex min-h-[52px] items-center px-4 py-3 text-sm text-muted">
            {localOnly ? "This session stays on this device." : "Free access. Your plan and progress are saved to your account."}
          </p>
        )}
      </SettingsGroup>

      <SettingsGroup title="Legal & Support">
        <LinkRow href="/privacy">Privacy</LinkRow>
        <LinkRow href="/consumer-health-data">Consumer Health Data Privacy Policy</LinkRow>
        <LinkRow href="/terms">Terms</LinkRow>
        <LinkRow href="/refunds">Refunds</LinkRow>
        <LinkRow href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LinkRow>
        <div className="px-4 py-3">
          <Disclaimer />
        </div>
      </SettingsGroup>

      {!localOnly && app.accountEmail && (
        <SettingsGroup title="Delete account">
          <div><AccountActions subscribed={isPaywallEnabled() && state.access === "paid"} showSignOut={false} /></div>
        </SettingsGroup>
      )}

      <p className="px-1 pb-1 text-center text-[11px] text-muted">Build {shortBuildId()}</p>

      {planOpen && (
        <Sheet title="Edit your plan" onClose={() => setPlanOpen(false)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div
                onFocus={() => setWeightFocused(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setWeightFocused(false);
                    setWeightTouched(true);
                  }
                }}
              >
                <NumberField label="Current weight" unit={weightUnit(units)} value={weight} onChange={setWeight} error={weightError} />
              </div>
              <div
                onFocus={() => setGoalFocused(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setGoalFocused(false);
                    setGoalTouched(true);
                  }
                }}
              >
                <NumberField label="Goal weight" unit={weightUnit(units)} value={goal} onChange={setGoal} error={goalError} />
              </div>
            </div>
            <PacePicker
              value={pace}
              onChange={setPace}
              body={{
                sex: profile.sex,
                age: profile.age,
                heightCm: profile.heightCm,
                startWeightKg: parseNumber(weight) === null ? profile.startWeightKg : fromDisplayWeight(parseNumber(weight)!, units),
                goalWeightKg: parseNumber(goal) === null ? profile.goalWeightKg : fromDisplayWeight(parseNumber(goal)!, units),
                activityLevel: profile.activityLevel,
              }}
            />
            <Segmented label="Meals per day" options={[["2", "2 + snack"], ["3", "3 + snack"]]} value={meals} onChange={setMeals} />
            <div>
              <p className="mb-1.5 text-sm font-medium">Eating style</p>
              <div className="grid grid-cols-2 gap-2">
                {EATING_STYLES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={diet === option.id}
                    onClick={() => setDiet(option.id)}
                    className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold ${diet === option.id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <SwitchRow label="Quick meals only" checked={quick} onChange={setQuick} />
              <p className="text-xs text-muted">Microwave, no-cook, or about 20 minutes</p>
            </div>
            <NumberField label="Daily step target" unit="steps" value={steps} onChange={setSteps} />
            <div className="rounded-[18px] bg-pale px-4 py-3">
              <p className="text-sm font-semibold text-link">Live preview</p>
              <p className="mt-1 text-[15px] tabular-nums">
                {preview.calorieTarget.toLocaleString("en-US")} kcal · {preview.proteinFloorG} g protein · {preview.stepTarget.toLocaleString("en-US")} steps
              </p>
              <p className="mt-1 text-xs text-muted">Protein floor uses 0.85 g per lb of the lower of your start and goal weight. It is never under 90 g or over 210 g.</p>
            </div>
            <SheetError>{planError}</SheetError>
            <Button data-keyboard-action="" disabled={busy || !planWeightsOk} onClick={savePlan}>Save plan</Button>
          </div>
        </Sheet>
      )}

    </>
  );
}

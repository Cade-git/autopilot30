"use client";

import { ChevronDown, ChevronRight, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AccountActions } from "@/components/account/AccountActions";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AppScreen } from "@/components/layout/AppScreen";
import { CycleAdaptSheet } from "@/components/plan/CycleAdaptSheet";
import { PushNotifications } from "@/components/settings/PushNotifications";
import type { ReadyState } from "@/components/layout/AppScreen";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { failureText, useToast } from "@/components/ui/Toast";
import { calcTargets, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { latestWeightKg, resolveWaterTargetOz, roundWaterTargetOz, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "@/lib/logic/water";
import { WORKOUT_MODE_LABELS, WORKOUT_MODES } from "@/lib/logic/workouts";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { shortBuildId } from "@/lib/buildId";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { isPaywallEnabled } from "@/lib/flags";
import { FitSettings, mealsChoice, type MealsChoice } from "@/components/personal/FitSettings";
import { targetsOn } from "@/lib/checkin";
import { ALLERGEN_LABEL, hasAllergies } from "@/lib/logic/allergens";
import { mealsLabel } from "@/lib/logic/personal";
import { rampedSteps } from "@/lib/logic/stepRamp";
import { demoSessionActive } from "@/lib/demoSession";
import { useApp } from "@/lib/store";
import type { DietPreference, Pace } from "@/lib/types";
import { formatWeight, fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

const DIETS: { id: DietPreference; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "no_pork", label: "No pork" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "microwave_only", label: "Microwave-only" },
];

const section = "mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted";
const row = "flex min-h-[52px] items-center justify-between gap-3 px-4 py-3";
const group = "divide-y divide-line overflow-hidden rounded-[22px] p-0";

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
    <section>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="mb-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-[18px] px-1 text-left"
      >
        <span>
          <span className={section + " mb-0 block"}>{title}</span>
          <span className="block text-sm text-muted">{summary}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <Collapse open={open}>{children}</Collapse>
    </section>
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
  const [pace, setPace] = useState<Pace>(profile.pace ?? "steady");
  const [meals, setMeals] = useState<MealsChoice>(mealsChoice(profile.mealsPerDay, state.personal.snack));
  const [diet, setDiet] = useState<DietPreference>(profile.dietPreference);
  const stepGoal = targetsOn(state, app.today).stepTarget;
  const [customSteps, setCustomSteps] = useState(profile.dailyStepTarget !== undefined);
  const [steps, setSteps] = useState(String(profile.dailyStepTarget ?? stepGoal));
  const suggestedWater = resolveWaterTargetOz(null, latestWeightKg(state.logs, profile.startWeightKg, app.today));
  const [waterTarget, setWaterTarget] = useState(String(state.waterTargetOz ?? suggestedWater));
  const [dislikes, setDislikes] = useState(state.foodDislikes);
  const [likes, setLikes] = useState(state.foodLikes);
  const [busy, setBusy] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [adaptOpen, setAdaptOpen] = useState(false);
  const [openFold, setOpenFold] = useState<"plan" | "food" | "fit" | "water" | "notes" | null>(null);
  // "Personalize more" on Today opens this part directly.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("open") === "fit") setOpenFold("fit");
  }, []);

  const preview = useMemo(() => {
    const startWeightKg = parseNumber(weight) === null ? profile.startWeightKg : fromDisplayWeight(parseNumber(weight)!, units);
    const goalWeightKg = parseNumber(goal) === null ? profile.goalWeightKg : fromDisplayWeight(parseNumber(goal)!, units);
    const dailyStepTarget = customSteps ? parseNumber(steps) ?? undefined : undefined;
    return calcTargets({
      sex: profile.sex,
      age: profile.age,
      heightCm: profile.heightCm,
      startWeightKg,
      goalWeightKg,
      activityLevel: profile.activityLevel,
      pace,
      dailyStepTarget,
      usualSteps: state.personal.usualSteps?.band,
    });
  }, [customSteps, goal, pace, profile, state.personal.usualSteps, steps, units, weight]);

  async function savePlan() {
    const start = parseNumber(weight);
    const nextGoal = parseNumber(goal);
    const stepTarget = parseNumber(steps);
    if (start === null || nextGoal === null || (customSteps && stepTarget === null)) return toast("Check the numbers and try again.");
    setBusy(true);
    const mealsPerDay = meals.startsWith("2") ? 2 : 3;
    const snack = meals.endsWith("s");
    const failure = await app.updatePlanSettings({
      startWeightKg: fromDisplayWeight(start, units),
      goalWeightKg: fromDisplayWeight(nextGoal, units),
      pace,
      mealsPerDay,
      dietPreference: diet,
      dailyStepTarget: customSteps ? Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(stepTarget!))) : undefined,
    }, (state.personal.snack ?? true) === snack ? undefined : { snack });
    setBusy(false);
    if (failure) return toast(failureText(failure));
    setPlanOpen(false);
    toast("Saved · Plan updated");
  }

  async function savePrefs() {
    setBusy(true);
    const failure = await app.saveFoodPrefs(dislikes, likes);
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Saved · Plan updated");
  }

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

      <SettingsFold
        title="Plan & Targets"
        summary={`${targetsOn(state, app.today).calorieTarget.toLocaleString("en-US")} kcal · ${state.targets.proteinFloorG} g protein · ${stepGoal.toLocaleString("en-US")} steps`}
        open={openFold === "plan"}
        onToggle={() => setOpenFold((cur) => (cur === "plan" ? null : "plan"))}
      >
        <Card className={group}>
          <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={() => setPlanOpen(true)}>
            <span>Current weight</span>
            <span className="flex items-center gap-1 tabular-nums text-muted">
              {formatWeight(profile.startWeightKg, units)}
              <ChevronRight size={18} aria-hidden />
            </span>
          </button>
          <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={() => setPlanOpen(true)}>
            <span>Goal weight</span>
            <span className="flex items-center gap-1 tabular-nums text-muted">
              {formatWeight(profile.goalWeightKg, units)}
              <ChevronRight size={18} aria-hidden />
            </span>
          </button>
          <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={() => setPlanOpen(true)}>
            <span>Step goal</span>
            <span className="flex items-center gap-1 tabular-nums text-muted">
              {stepGoal.toLocaleString("en-US")}
              <ChevronRight size={18} aria-hidden />
            </span>
          </button>
          <div className={row}>
            <span>Calories</span>
            <span className="tabular-nums text-muted">{targetsOn(state, app.today).calorieTarget.toLocaleString("en-US")} kcal</span>
          </div>
          <div className={row}>
            <span>Protein floor</span>
            <span className="tabular-nums text-muted">{state.targets.proteinFloorG} g</span>
          </div>
          <div className={row}>
            <span>Meals per day</span>
            <span className="text-muted">{mealsLabel(profile.mealsPerDay, state.personal)}</span>
          </div>
          <Link href="/numbers" className={`${row} font-semibold text-action`}>
            Why these numbers
            <ChevronRight size={18} aria-hidden />
          </Link>
          <button type="button" className={`${row} w-full text-left active:bg-inset`} onClick={() => setAdaptOpen(true)}>
            <span>Review & Adapt Next Month</span>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </button>
        </Card>
      </SettingsFold>

      <SettingsFold
        title="Allergies & Daily Life"
        summary={hasAllergies(state.personal) ? [...state.personal.allergies.map((a) => ALLERGEN_LABEL[a]), ...state.personal.customAllergens].join(", ") : "Allergies, cooking time, budget, usual steps"}
        open={openFold === "fit"}
        onToggle={() => setOpenFold((cur) => (cur === "fit" ? null : "fit"))}
      >
        <FitSettings key={JSON.stringify([state.personal.allergies, state.personal.customAllergens, state.personal.snack, state.personal.cookTime, state.personal.budget, state.personal.usualSteps, profile.mealsPerDay])} state={state} />
      </SettingsFold>

      <SettingsFold
        title="Water & Workouts"
        summary={`${state.waterUnit === "cups" ? `${Number(((state.waterTargetOz ?? suggestedWater) / 8).toFixed(1))} cups` : `${state.waterTargetOz ?? suggestedWater} oz`} · ${WORKOUT_MODE_LABELS[state.workoutMode]}`}
        open={openFold === "water"}
        onToggle={() => setOpenFold((cur) => (cur === "water" ? null : "water"))}
      >
        <Card className="space-y-4 overflow-hidden rounded-[22px]">
          <div>
            <p className="font-semibold">Daily water target</p>
            <p className="mt-0.5 text-sm text-muted">
              Suggested <span className="tabular-nums">{suggestedWater} oz</span> from your weight. Optional — skipping never breaks your streak.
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
        </Card>
      </SettingsFold>

      <SettingsFold
        title="Food Preferences"
        summary={prefSummary}
        open={openFold === "food"}
        onToggle={() => setOpenFold((cur) => (cur === "food" ? null : "food"))}
      >
        <Card className="space-y-4 overflow-hidden rounded-[22px]">
          <div>
            <p className="font-semibold">Foods you like or avoid</p>
            <p className="mt-0.5 text-sm text-muted">{prefSummary}</p>
          </div>
          <FoodPrefEditor
            dislikes={dislikes}
            likes={likes}
            onChange={({ dislikes: nextDislikes, likes: nextLikes }) => {
              setDislikes(nextDislikes);
              setLikes(nextLikes);
            }}
          />
          <Button disabled={busy} onClick={savePrefs}>Save food preferences</Button>
        </Card>
      </SettingsFold>

      <SettingsFold
        title="Notifications"
        summary="Morning plan, meals, streak, and hydration reminders"
        open={openFold === "notes"}
        onToggle={() => setOpenFold((cur) => (cur === "notes" ? null : "notes"))}
      >
        <PushNotifications />
      </SettingsFold>

      <section>
        <p className={section}>Account & Sync</p>
        <Card className={group}>
          <div className={row}>
            <span className="text-muted">Status</span>
            <span className="font-semibold">{status}</span>
          </div>
          {app.accountEmail && !localOnly && (
            <div className={row}>
              <span className="text-muted">Email</span>
              <span className="max-w-[60%] truncate font-semibold">{app.accountEmail}</span>
            </div>
          )}
          <div className={row}>
            <span className="text-muted">Last synced</span>
            <span className="max-w-[58%] truncate text-right font-semibold">
              {app.lastSyncedAt ? new Date(app.lastSyncedAt).toLocaleString() : localOnly ? "Stays on this device" : "Not yet"}
            </span>
          </div>
          {!localOnly && (
            <Link href="/account" className={`${row} font-semibold text-action`}>
              Sign out & account
              <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </Card>
      </section>

      <section>
        <p className={section}>{isPaywallEnabled() ? "Billing & Refunds" : "Access"}</p>
        <Card className={group}>
          {isPaywallEnabled() ? (
            <>
              <div className="px-4 py-3 text-sm text-muted">{REFUND_PROMISE}</div>
              <Link href="/refunds" className={`${row} font-semibold text-action`}>
                Refunds & cancellation
                <ChevronRight size={18} aria-hidden />
              </Link>
              {state.access === "paid" && !localOnly ? (
                <div className="divide-y divide-line">
                  <ManageSubscription className={`${row} w-full font-semibold text-action`} />
                </div>
              ) : (
                <p className="px-4 py-3 text-sm text-muted">Billing tools appear here after you subscribe.</p>
              )}
            </>
          ) : (
            <div className="px-4 py-3 text-sm text-muted">
              {localOnly ? "This session stays on this device." : "Free access. Your plan and progress are saved to your account."}
            </div>
          )}
        </Card>
      </section>

      <section>
        <p className={section}>Legal & Support</p>
        <Card className={group}>
          <Link href="/privacy" className={`${row} font-semibold`}>
            Privacy
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </Link>
          <Link href="/terms" className={`${row} font-semibold`}>
            Terms
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={`${row} font-semibold`}>
            {SUPPORT_EMAIL}
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </a>
          <div className="px-4 py-3">
            <Disclaimer />
          </div>
        </Card>
      </section>

      {!localOnly && app.accountEmail && (
        <section>
          <p className={section}>Danger Zone</p>
          <Card className={group}>
            <AccountActions subscribed={isPaywallEnabled() && state.access === "paid"} showSignOut={false} showDelete />
          </Card>
        </section>
      )}

      <p className="px-1 pb-1 text-center text-[11px] text-muted">Build {shortBuildId()}</p>

      {planOpen && (
        <Sheet title="Edit your plan" onClose={() => setPlanOpen(false)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Current weight" unit={weightUnit(units)} value={weight} onChange={setWeight} />
              <NumberField label="Goal weight" unit={weightUnit(units)} value={goal} onChange={setGoal} />
            </div>
            <Segmented label="Pace" options={[["gentle", "Relaxed"], ["steady", "Steady"], ["faster", "Faster"]]} value={pace} onChange={setPace} />
            <Segmented label="Meals per day" options={[["2", "2"], ["3", "3"], ["3s", "3 + snack"], ...(profile.mealsPerDay === 2 && (state.personal.snack ?? true) ? [["2s", "2 + snack"] as const] : [])]} value={meals} onChange={setMeals} />
            <div>
              <p className="mb-1.5 text-sm font-medium">Diet</p>
              <div className="grid grid-cols-2 gap-2">
                {DIETS.map((option) => (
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
            <Segmented label="Step goal" options={[["auto", "Automatic steps"], ["custom", "My own goal"]]} value={customSteps ? "custom" : "auto"} onChange={(v) => setCustomSteps(v === "custom")} />
            {customSteps && <NumberField label="Daily step target" unit="steps" value={steps} onChange={setSteps} />}
            <div className="rounded-[18px] bg-pale px-4 py-3">
              <p className="text-sm font-semibold text-link">Live preview</p>
              <p className="mt-1 text-[15px] tabular-nums">
                {preview.calorieTarget.toLocaleString("en-US")} kcal · {preview.proteinFloorG} g protein · {(customSteps ? preview.stepTarget : rampedSteps(state.personal.usualSteps, preview.stepTarget, app.today)).toLocaleString("en-US")} steps
              </p>
              <p className="mt-1 text-xs text-muted">Protein floor uses 0.85 g per lb of the lower of start and goal, clamped 90–210 g.</p>
            </div>
            <Button disabled={busy} onClick={savePlan}>Save plan</Button>
          </div>
        </Sheet>
      )}

      {adaptOpen && <CycleAdaptSheet state={state} today={app.today} onClose={() => setAdaptOpen(false)} />}

    </>
  );
}

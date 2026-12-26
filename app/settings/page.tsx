"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { SwitchRow } from "@/components/ui/Switch";
import { failureText, useToast } from "@/components/ui/Toast";
import { calcTargets, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { NOTIFICATION_KEYS, NOTIFICATION_LABELS, normalizeNotifications } from "@/lib/logic/notifications";
import { useApp } from "@/lib/store";
import type { DietPreference, Pace } from "@/lib/types";
import { fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

const DIETS: { id: DietPreference; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "no_pork", label: "No pork" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "microwave_only", label: "Microwave-only" },
];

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
  const units = profile.units;

  const [weight, setWeight] = useState(String(Number(toDisplayWeight(profile.startWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
  const [goal, setGoal] = useState(String(Number(toDisplayWeight(profile.goalWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
  const [pace, setPace] = useState<Pace>(profile.pace ?? "steady");
  const [meals, setMeals] = useState<"2" | "3">(profile.mealsPerDay === 2 ? "2" : "3");
  const [diet, setDiet] = useState<DietPreference>(profile.dietPreference);
  const [steps, setSteps] = useState(String(profile.dailyStepTarget ?? state.targets.stepTarget));
  const [dislikes, setDislikes] = useState(state.foodDislikes);
  const [likes, setLikes] = useState(state.foodLikes);
  const [busy, setBusy] = useState(false);
  const notifications = normalizeNotifications(state.settings.notifications);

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

  async function savePlan() {
    const start = parseNumber(weight);
    const nextGoal = parseNumber(goal);
    const stepTarget = parseNumber(steps);
    if (start === null || nextGoal === null || stepTarget === null) return toast("Check the numbers and try again.");
    setBusy(true);
    const failure = await app.updatePlanSettings({
      startWeightKg: fromDisplayWeight(start, units),
      goalWeightKg: fromDisplayWeight(nextGoal, units),
      pace,
      mealsPerDay: meals === "2" ? 2 : 3,
      dietPreference: diet,
      dailyStepTarget: Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(stepTarget))),
    });
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Plan updated. Calories and protein were recalculated.");
  }

  async function savePrefs() {
    setBusy(true);
    const failure = await app.saveFoodPrefs(dislikes, likes);
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Food likes and dislikes saved. Upcoming meals were updated.");
  }

  const section = "text-xs font-semibold uppercase tracking-wide text-muted px-1 mb-2";
  const row = "flex min-h-11 items-center justify-between gap-3 px-4 py-3";

  return (
    <>
      <h1 className="screen-title">Settings</h1>

      <section>
        <p className={section}>Edit your plan</p>
        <Card className="space-y-4 rounded-[22px]">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Current weight" unit={weightUnit(units)} value={weight} onChange={setWeight} />
            <NumberField label="Goal weight" unit={weightUnit(units)} value={goal} onChange={setGoal} />
          </div>
          <Segmented label="Pace" options={[["gentle", "Gentle"], ["steady", "Steady"], ["faster", "Faster"]]} value={pace} onChange={setPace} />
          <Segmented label="Meals per day" options={[["2", "2 + snack"], ["3", "3 + snack"]]} value={meals} onChange={setMeals} />
          <div>
            <p className="mb-1.5 text-sm font-medium">Diet</p>
            <div className="grid grid-cols-2 gap-2">
              {DIETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={diet === option.id}
                  onClick={() => setDiet(option.id)}
                  className={`min-h-11 rounded-full px-3 text-sm font-semibold ${diet === option.id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <NumberField label="Daily step target" unit="steps" value={steps} onChange={setSteps} />
          <div className="rounded-[18px] bg-pale px-4 py-3">
            <p className="text-sm font-semibold text-link">Live preview</p>
            <p className="mt-1 text-[15px] tabular-nums">
              {preview.calorieTarget.toLocaleString("en-US")} kcal · {preview.proteinFloorG} g protein · {preview.stepTarget.toLocaleString("en-US")} steps
            </p>
            <p className="mt-1 text-xs text-muted">Protein floor uses 0.85 g per lb of the lower of start and goal, clamped 90–210 g.</p>
          </div>
          <Button disabled={busy} onClick={savePlan}>Save plan</Button>
        </Card>
      </section>

      <section>
        <p className={section}>Food likes & dislikes</p>
        <Card className="space-y-4 rounded-[22px]">
          <FoodPrefEditor dislikes={dislikes} likes={likes} onChange={({ dislikes: nextDislikes, likes: nextLikes }) => { setDislikes(nextDislikes); setLikes(nextLikes); }} />
          <Button disabled={busy} onClick={savePrefs}>Save food preferences</Button>
        </Card>
      </section>

      <section>
        <p className={section}>Push notifications</p>
        <Card className="divide-y divide-line overflow-hidden rounded-[22px] p-0">
          {NOTIFICATION_KEYS.map((key) => {
            const pref = notifications[key];
            return (
              <div key={key} className="px-4 py-2">
                <SwitchRow
                  label={NOTIFICATION_LABELS[key].title}
                  checked={pref.enabled}
                  onChange={(enabled) => app.updateNotifications({ ...notifications, [key]: { ...pref, enabled } })}
                />
                <p className="pb-1 text-xs text-muted">{NOTIFICATION_LABELS[key].hint}</p>
                <label className="mb-2 flex min-h-11 items-center justify-between gap-3 text-sm">
                  Preferred time
                  <input
                    type="time"
                    value={pref.time}
                    onChange={(e) => app.updateNotifications({ ...notifications, [key]: { ...pref, time: e.target.value } })}
                    className="min-h-11 rounded-control border border-line bg-surface px-3 text-[16px]"
                  />
                </label>
              </div>
            );
          })}
        </Card>
      </section>

      <section>
        <p className={section}>Account & sync</p>
        <Card className="divide-y divide-line overflow-hidden rounded-[22px] p-0">
          <div className={row}>
            <span className="text-muted">Status</span>
            <span className="font-semibold">
              {filming ? "Filming mode" : demo || quizDemo ? "Demo mode" : app.accountEmail ? "Signed in" : "This device"}
            </span>
          </div>
          {app.accountEmail && !demo && !filming && !quizDemo && (
            <div className={row}>
              <span className="text-muted">Email</span>
              <span className="max-w-[60%] truncate font-semibold">{app.accountEmail}</span>
            </div>
          )}
          <div className={row}>
            <span className="text-muted">Last synced</span>
            <span className="font-semibold">{app.lastSyncedAt ? new Date(app.lastSyncedAt).toLocaleString() : filming || demo || quizDemo ? "Stays on this device" : "Not yet"}</span>
          </div>
          {!demo && !filming && !quizDemo && (
            <Link href="/account" className={`${row} font-semibold text-action`}>Sign out & account</Link>
          )}
        </Card>
      </section>

      <section>
        <p className={section}>Billing & easy refunds</p>
        <Card className="space-y-3 rounded-[22px]">
          <p className="text-sm text-muted">{REFUND_PROMISE}</p>
          {state.access === "paid" && !filming && !quizDemo && !demo ? (
            <div className="space-y-2">
              <ManageSubscription className="flex min-h-11 w-full items-center justify-center font-semibold text-action" />
            </div>
          ) : (
            <p className="text-sm text-muted">Billing tools appear here after you subscribe.</p>
          )}
        </Card>
      </section>

      <section>
        <p className={section}>Privacy, terms & support</p>
        <Card className="divide-y divide-line overflow-hidden rounded-[22px] p-0">
          <Link href="/privacy" className={`${row} font-semibold`}>Privacy</Link>
          <Link href="/terms" className={`${row} font-semibold`}>Terms</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={`${row} font-semibold`}>{SUPPORT_EMAIL}</a>
        </Card>
      </section>
    </>
  );
}

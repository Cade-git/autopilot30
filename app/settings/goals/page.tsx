"use client";

import { useMemo, useState } from "react";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import { calcTargets, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { useApp } from "@/lib/store";
import type { Pace } from "@/lib/types";
import { fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

export default function GoalsPage() {
  return <SettingsSubpage title="Weight & goals">{(state) => <Goals state={state} />}</SettingsSubpage>;
}

function Goals({ state }: { state: Parameters<Parameters<typeof SettingsSubpage>[0]["children"]>[0] }) {
  const app = useApp();
  const toast = useToast();
  const { profile } = state;
  const units = profile.units;
  const [weight, setWeight] = useState(String(Number(toDisplayWeight(profile.startWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
  const [goal, setGoal] = useState(String(Number(toDisplayWeight(profile.goalWeightKg, units).toFixed(units === "metric" ? 2 : 1))));
  const [pace, setPace] = useState<Pace>(profile.pace ?? "steady");
  const [steps, setSteps] = useState(String(profile.dailyStepTarget ?? state.targets.stepTarget));
  const [busy, setBusy] = useState(false);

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
  }, [goal, pace, profile, state.targets.stepTarget, steps, units, weight]);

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
      dailyStepTarget: Math.min(STEP_TARGET_MAX, Math.max(STEP_TARGET_MIN, Math.round(stepTarget))),
    });
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Saved · Plan updated");
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Current weight" unit={weightUnit(units)} value={weight} onChange={setWeight} />
        <NumberField label="Goal weight" unit={weightUnit(units)} value={goal} onChange={setGoal} />
      </div>
      <Segmented label="Pace" options={[["gentle", "Gentle"], ["steady", "Steady"], ["faster", "Faster"]]} value={pace} onChange={setPace} />
      <NumberField label="Daily step target" unit="steps" value={steps} onChange={setSteps} />
      <div className="rounded-[18px] bg-pale px-4 py-3">
        <p className="text-sm font-semibold text-link">Live preview</p>
        <p className="mt-1 text-[15px] tabular-nums">
          {preview.calorieTarget.toLocaleString("en-US")} kcal · {preview.proteinFloorG} g protein · {preview.stepTarget.toLocaleString("en-US")} steps
        </p>
      </div>
      <Button disabled={busy} onClick={() => void savePlan()}>Save plan</Button>
    </>
  );
}

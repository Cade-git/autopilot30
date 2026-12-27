"use client";

import { useState } from "react";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";

export default function MealsPage() {
  return <SettingsSubpage title="Meals per day">{(state) => <Meals mealsPerDay={state.profile.mealsPerDay} />}</SettingsSubpage>;
}

function Meals({ mealsPerDay }: { mealsPerDay: number }) {
  const app = useApp();
  const toast = useToast();
  const [meals, setMeals] = useState<"2" | "3">(mealsPerDay === 2 ? "2" : "3");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const failure = await app.updatePlanSettings({ mealsPerDay: meals === "2" ? 2 : 3 });
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Saved · Plan updated");
  }

  return (
    <>
      <Segmented label="Meals per day" options={[["2", "2 + snack"], ["3", "3 + snack"]]} value={meals} onChange={setMeals} />
      <Button disabled={busy} onClick={() => void save()}>Save meals</Button>
    </>
  );
}

"use client";

import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import { todayKey } from "@/lib/dates";
import { DEFAULT_BUDGET, DEFAULT_COOK_TIME, type Budget, type CookTime } from "@/lib/logic/personal";
import type { StepBand } from "@/lib/logic/stepRamp";
import { slotsFor } from "@/lib/plan";
import { useApp } from "@/lib/store";
import { AllergyEditor, typedAllergies, type AllergyValue } from "./AllergyEditor";
import { BudgetField, CookTimeField, StepBandField } from "./fields";

export type MealsChoice = "2" | "3" | "2s" | "3s";
export const mealsChoice = (mealsPerDay: 2 | 3, snack: boolean | null): MealsChoice => `${mealsPerDay}${(snack ?? true) ? "s" : ""}`;

/** Allergies, meals, cooking time, budget and usual steps, saved together. */
export function FitSettings({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { profile, personal } = state;
  const saved = mealsChoice(profile.mealsPerDay, personal.snack);
  const [allergy, setAllergy] = useState<AllergyValue>({ allergies: personal.allergies, customAllergens: personal.customAllergens, typed: "" });
  const [meals, setMeals] = useState<MealsChoice>(saved);
  const [cookTime, setCookTime] = useState<CookTime>(personal.cookTime ?? DEFAULT_COOK_TIME);
  const [budget, setBudget] = useState<Budget>(personal.budget ?? DEFAULT_BUDGET);
  const [band, setBand] = useState<StepBand | null>(personal.usualSteps?.band ?? null);
  const [busy, setBusy] = useState(false);
  const mealsPerDay = meals.startsWith("2") ? 2 : 3;
  const snack = meals.endsWith("s");

  async function save() {
    setBusy(true);
    const failure = await app.savePersonal(
      {
        ...typedAllergies(allergy),
        cookTime,
        budget,
        snack,
        ...(band && band !== personal.usualSteps?.band ? { usualSteps: { band, since: todayKey() } } : {}),
      },
      mealsPerDay,
    );
    setBusy(false);
    toast(failure ? failureText(failure) : "Saved · Plan updated");
  }

  return (
    <Card className="space-y-6 overflow-hidden rounded-[22px]">
      <div>
        <p className="mb-2 font-semibold">Allergies</p>
        <AllergyEditor value={allergy} onChange={(patch) => setAllergy((cur) => ({ ...cur, ...patch }))} diet={profile.dietPreference} slots={slotsFor(mealsPerDay, snack)} foodDislikes={state.foodDislikes} customRecipes={state.customRecipes} />
      </div>
      <div>
        <p className="mb-2 font-semibold">Meals per day</p>
        <Segmented
          label="Meals per day"
          options={[["2", "2"], ["3", "3"], ["3s", "3 + snack"], ...(saved === "2s" ? [["2s", "2 + snack"] as const] : [])]}
          value={meals}
          onChange={setMeals}
        />
      </div>
      <CookTimeField value={cookTime} onChange={setCookTime} />
      <BudgetField value={budget} onChange={setBudget} />
      <div>
        <StepBandField value={band} onChange={setBand} />
        {profile.dailyStepTarget !== undefined && <p className="mt-2 text-sm text-muted">You set your own step goal, so that one is used. Switch it to automatic in Plan &amp; Targets.</p>}
      </div>
      <Button disabled={busy} onClick={save}>Save and update my plan</Button>
    </Card>
  );
}

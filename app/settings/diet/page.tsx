"use client";

import { useState } from "react";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { Button } from "@/components/ui/Button";
import { failureText, useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";
import type { DietPreference } from "@/lib/types";

const DIETS: { id: DietPreference; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "no_pork", label: "No pork" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "microwave_only", label: "Microwave-only" },
];

export default function DietPage() {
  return <SettingsSubpage title="Diet">{(state) => <Diet state={state} />}</SettingsSubpage>;
}

function Diet({ state }: { state: { profile: { dietPreference: DietPreference } } }) {
  const app = useApp();
  const toast = useToast();
  const [diet, setDiet] = useState<DietPreference>(state.profile.dietPreference);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const failure = await app.updatePlanSettings({ dietPreference: diet });
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast("Saved · Plan updated");
  }

  return (
    <>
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
      <Button disabled={busy} onClick={() => void save()}>Save diet</Button>
    </>
  );
}

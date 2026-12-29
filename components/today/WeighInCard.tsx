"use client";

import { Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { UnitSystem } from "@/lib/types";
import { fromDisplayWeight, isPlausibleWeightKg, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

interface Props {
  weightKg: number | undefined;
  units: UnitSystem;
  onSave: (weightKg: number) => void;
}

/** Render with a `key` per day so the draft resets when the day changes. */
export function WeighInCard({ weightKg, units, onSave }: Props) {
  const saved = weightKg === undefined ? "" : toDisplayWeight(weightKg, units).toFixed(1);
  const [text, setText] = useState(saved);
  const [error, setError] = useState<string | null>(null);

  function save() {
    const value = parseNumber(text);
    const kg = value === null ? null : fromDisplayWeight(value, units);
    if (kg === null || !isPlausibleWeightKg(kg)) {
      setError(`Enter your weight in ${weightUnit(units)}.`);
      return;
    }
    onSave(kg);
  }

  return (
    <Card id="weigh-in" className="scroll-mt-[calc(72px+env(safe-area-inset-top))]">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h2 className="card-title flex items-center gap-2"><Scale size={20} strokeWidth={1.75} className="text-action" aria-hidden /> Morning weigh-in</h2>
        <NumberField label="Weight" unit={weightUnit(units)} value={text} error={error} onChange={(v) => { setText(v); setError(null); }} />
        <Button data-keyboard-action="" type="submit" variant="outline" size="md" className="w-full" disabled={!text}>{saved ? "Update" : "Save"}</Button>
        {saved && (
          <p className="text-sm text-muted">
            Logged. Daily jumps are normal — trust the 7-day trend.{" "}
            <Link href="/progress" className="-my-3 inline-block py-3 font-semibold text-action">See my trend</Link>
          </p>
        )}
      </form>
    </Card>
  );
}

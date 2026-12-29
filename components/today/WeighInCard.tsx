"use client";

import { Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import type { UnitSystem } from "@/lib/types";
import { fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";

interface Props {
  weightKg: number | undefined;
  units: UnitSystem;
  heightCm?: number;
  onSave: (weightKg: number) => void;
}

function weighInError(text: string, units: UnitSystem, heightCm: number | undefined, show: boolean): string | null {
  return (
    quizWeightTooLowError(text, units, heightCm ?? null, show, "current") ??
    quizWeightError(text, units, show)
  );
}

/** Render with a `key` per day so the draft resets when the day changes. */
export function WeighInCard({ weightKg, units, heightCm, onSave }: Props) {
  const saved = weightKg === undefined ? "" : toDisplayWeight(weightKg, units).toFixed(1);
  const [text, setText] = useState(saved);
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const liveError = weighInError(text, units, heightCm, true);
  const error = !focused && touched ? liveError : null;
  const canSave = !!text && !liveError;

  function save() {
    setTouched(true);
    if (!canSave) return;
    const value = parseNumber(text);
    const kg = value === null ? null : fromDisplayWeight(value, units);
    if (kg === null) return;
    onSave(kg);
  }

  return (
    <Card id="weigh-in" className="scroll-mt-[calc(72px+env(safe-area-inset-top))]">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h2 className="card-title flex items-center gap-2"><Scale size={20} strokeWidth={1.75} className="text-action" aria-hidden /> Morning weigh-in</h2>
        <div
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setFocused(false);
              setTouched(true);
            }
          }}
        >
          <NumberField
            label="Weight"
            unit={weightUnit(units)}
            value={text}
            error={error}
            onChange={(v) => { setText(v); }}
          />
        </div>
        <Button data-keyboard-action="" type="submit" variant="outline" size="md" className="w-full" disabled={!canSave}>{saved ? "Update" : "Save"}</Button>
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

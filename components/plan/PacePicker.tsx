"use client";

import { useEffect } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { FASTEST_SAFE_PACE, fasterPaceAvailable } from "@/lib/calc";
import type { ActivityLevel, Pace, Sex } from "@/lib/types";

export interface PaceBody {
  sex: Sex;
  age: number;
  heightCm: number;
  startWeightKg: number;
  goalWeightKg: number;
  activityLevel: ActivityLevel;
}

const OPTIONS: readonly (readonly [Pace, string])[] = [
  ["gentle", "Gentle"],
  ["steady", "Steady"],
  ["faster", "Faster"],
];

/** Pace choices. Faster is unavailable when the safety caps make it the same as Steady. */
export function PacePicker({
  value,
  onChange,
  body,
}: {
  value: Pace;
  onChange: (pace: Pace) => void;
  body: PaceBody | null;
}) {
  const fasterOk = !body || fasterPaceAvailable(body);
  const shown: Pace = value === "faster" && !fasterOk ? "steady" : value;

  useEffect(() => {
    if (value === "faster" && !fasterOk) onChange("steady");
  }, [fasterOk, onChange, value]);

  return (
    <div className="space-y-2">
      <Segmented
        label="Pace"
        options={OPTIONS}
        value={shown}
        onChange={(next) => {
          if (next === "faster" && !fasterOk) return;
          onChange(next);
        }}
        disabled={fasterOk ? [] : ["faster"]}
      />
      {!fasterOk && <p className="text-sm text-muted">{FASTEST_SAFE_PACE}</p>}
    </div>
  );
}

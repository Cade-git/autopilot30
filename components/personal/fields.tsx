"use client";

import { Segmented } from "@/components/ui/Segmented";
import type { Budget, CookTime } from "@/lib/logic/personal";
import { STEP_BAND_LABEL, STEP_BANDS, type StepBand } from "@/lib/logic/stepRamp";
import { Chip } from "./Chip";

export function StepBandField({ value, onChange }: { value: StepBand | null; onChange: (band: StepBand) => void }) {
  return (
    <div>
      <p className="font-semibold">About how many steps do you walk on a normal day?</p>
      <p className="mt-0.5 text-sm text-muted">Your goal starts just above this and climbs a little each week. A guess is fine.</p>
      <div role="radiogroup" aria-label="Steps on a normal day" className="mt-3 grid grid-cols-2 gap-2">
        {STEP_BANDS.map((band) => <Chip key={band} radio on={value === band} onClick={() => onChange(band)}>{STEP_BAND_LABEL[band]}</Chip>)}
      </div>
    </div>
  );
}

export function CookTimeField({ value, onChange }: { value: CookTime; onChange: (time: CookTime) => void }) {
  return (
    <div>
      <p className="mb-2 font-semibold">Cooking time per meal</p>
      <Segmented label="Cooking time per meal" options={[["5", "5 min"], ["15", "15 min"], ["30", "30+ min"]]} value={String(value) as "5" | "15" | "30"} onChange={(v) => onChange(Number(v) as CookTime)} />
    </div>
  );
}

export function BudgetField({ value, onChange }: { value: Budget; onChange: (budget: Budget) => void }) {
  return (
    <div>
      <p className="mb-2 font-semibold">Grocery budget</p>
      <Segmented label="Grocery budget" options={[["tight", "Tight"], ["normal", "Normal"], ["flexible", "Flexible"]]} value={value} onChange={onChange} />
    </div>
  );
}

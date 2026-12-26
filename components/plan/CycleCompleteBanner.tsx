"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cycleNumberOf, isCycleComplete } from "@/lib/cycle";
import type { AppState } from "@/lib/types";
import { CycleAdaptSheet } from "./CycleAdaptSheet";

export function CycleCompleteBanner({ state, today }: { state: AppState; today: string }) {
  const [open, setOpen] = useState(false);
  if (!state.profile || !isCycleComplete(state, today)) return null;
  const month = cycleNumberOf(state);

  return (
    <>
      <div className="glass glass-blur space-y-3 rounded-[22px] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-link">Month {month} complete</p>
        <h2 className="card-title">Month Complete — Your Next 30-Day Plan</h2>
        <p className="text-sm text-muted">
          Review how this cycle went, then start a fresh plan weighted toward the meals you loved.
        </p>
        <Button onClick={() => setOpen(true)}>Review & Adapt Next Month</Button>
      </div>
      {open && <CycleAdaptSheet state={state} today={today} onClose={() => setOpen(false)} />}
    </>
  );
}

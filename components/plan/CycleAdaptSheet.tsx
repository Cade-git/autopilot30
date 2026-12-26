"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { failureText, useToast } from "@/components/ui/Toast";
import { previewCycleAdaptation } from "@/lib/adaptation";
import { cycleNumberOf } from "@/lib/cycle";
import { useApp } from "@/lib/store";
import type { AppState } from "@/lib/types";
import { formatWeight, kgToLb } from "@/lib/units";

export function CycleAdaptSheet({
  state,
  today,
  onClose,
}: {
  state: AppState;
  today: string;
  onClose: () => void;
}) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const preview = previewCycleAdaptation(state, today);
  const units = state.profile?.units ?? "imperial";
  const nextMonth = (preview?.nextCycleNumber ?? cycleNumberOf(state) + 1);

  async function startNext() {
    setBusy(true);
    const failure = await app.startNextCycle();
    setBusy(false);
    if (failure) return toast(failureText(failure));
    toast(`Month ${nextMonth} is ready. Your new 30-day plan starts today.`);
    onClose();
    window.scrollTo(0, 0);
  }

  return (
    <Sheet title="Month Complete — Your Next 30-Day Plan" onClose={onClose}>
      {!preview || !state.profile ? (
        <p className="text-sm text-muted">Finish setting up your plan to review next month.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] leading-relaxed text-ink">{preview.summary}</p>

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Check-ins" value={`${preview.progress.checkInPct}%`} />
            <Stat
              label="Weight"
              value={
                preview.progress.weightChangeLb === null
                  ? "No weigh-in"
                  : `${preview.progress.weightChangeLb > 0 ? "+" : ""}${preview.progress.weightChangeLb.toFixed(1)} lb`
              }
            />
            <Stat
              label="Pace"
              value={preview.progress.lbPerWeek === null ? "—" : `${preview.progress.lbPerWeek.toFixed(1)} lb/wk`}
            />
            <Stat
              label="Avg steps"
              value={preview.progress.avgSteps === null ? "—" : preview.progress.avgSteps.toLocaleString("en-US")}
            />
          </div>

          {preview.progress.latestWeightKg !== null && (
            <p className="text-sm text-muted">
              Latest weigh-in {formatWeight(preview.progress.latestWeightKg, units)}
              {" · "}
              started at {kgToLb(preview.progress.startWeightKg).toFixed(1)} lb
            </p>
          )}

          <div className="overflow-hidden rounded-[18px] border border-line">
            <BeforeAfter label="Calories" before={`${preview.before.calorieTarget.toLocaleString("en-US")} kcal`} after={`${preview.after.calorieTarget.toLocaleString("en-US")} kcal`} />
            <BeforeAfter label="Protein" before={`${preview.before.proteinFloorG} g`} after={`${preview.after.proteinFloorG} g`} />
            <BeforeAfter label="Steps" before={preview.before.stepTarget.toLocaleString("en-US")} after={preview.after.stepTarget.toLocaleString("en-US")} />
            <BeforeAfter
              label="Favorites boosted"
              before={`${preview.progress.favoriteMealIds.length} saved`}
              after="3×–4× next plan"
            />
          </div>

          <Button disabled={busy} onClick={startNext}>
            Start Month {nextMonth} Plan
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] bg-pale px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function BeforeAfter({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-3 py-2 last:border-b-0">
      <span className="shrink-0 text-sm text-muted">{label}</span>
      <span className="min-w-0 text-right text-sm tabular-nums">
        <span className="text-muted">{before}</span>
        <span className="mx-1 text-muted">→</span>
        <span className="font-semibold text-ink">{after}</span>
      </span>
    </div>
  );
}

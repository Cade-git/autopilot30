"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { whyNewTargets } from "@/lib/recheck";
import type { NewTargets, UserProfile } from "@/lib/types";
import { CARD_PAD } from "./todayLayout";

const num = (n: number) => n.toLocaleString("en-US");

/** Targets that changed by themselves, and why. */
export function NewTargetsCard({ targets, units, onDone }: { targets: NewTargets; units: UserProfile["units"]; onDone: () => void }) {
  const { before, after, month } = targets;
  const rows = [
    ["Calories", before.calorieTarget, after.calorieTarget, ""],
    ["Protein", before.proteinFloorG, after.proteinFloorG, " g"],
    ["Steps", before.stepTarget, after.stepTarget, ""],
  ] as const;
  return (
    <Card className={`space-y-3 ${CARD_PAD}`}>
      <section aria-label="Your new targets">
        <h2 className="card-title">{month ? `Month ${month} starts today` : "Your new targets"}</h2>
        <p className="mt-1 text-body-sm text-muted">{whyNewTargets(targets, units)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {rows.map(([label, was, now, unit]) => (
            <div key={label} className="rounded-control bg-pale px-1 py-2">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{num(now)}{unit}</dd>
              <dd className="text-xs tabular-nums text-muted">{was === now ? "same" : `was ${num(was)}`}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-muted">{month ? "Your meals and grocery list are ready." : "This starts tomorrow. Your meals and grocery list are resized for you."}</p>
        <p className="mt-1 text-sm text-muted">You can change your pace or goal in Settings.</p>
      </section>
      <Button variant="outline" size="md" className="w-full" onClick={onDone}>Got it</Button>
    </Card>
  );
}

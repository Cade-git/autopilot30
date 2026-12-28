"use client";

import { Scale } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { WeightPoint } from "@/lib/calc";
import type { UnitSystem } from "@/lib/types";
import { formatWeight, weightUnit } from "@/lib/units";

interface Props {
  points: WeightPoint[];
  goalKg: number;
  units: UnitSystem;
}

/** Beyond this distance the goal line would squash the trend flat, so it is written out instead. */
const GOAL_LINE_MAX_GAP_KG = 3;

/** Same chrome and fixed chart height as WeightChart, without Recharts. */
export function WeightChartPlaceholder({ points, goalKg, units }: Props) {
  const weighIns = points.flatMap((p) => (p.weightKg === null ? [] : [p.weightKg]));
  if (weighIns.length < 2) {
    return (
      <EmptyState
        icon={<Scale size={22} />}
        title="Your trend starts with a weigh-in"
        body={weighIns.length === 0 ? "Log this morning’s weight on Today. After a few mornings, the 7-day line appears here." : "One weigh-in is saved. Log another morning and the trend line will show up."}
        action={<Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} w-full`}>Log a weigh-in</Link>}
      />
    );
  }

  const goalNear = Math.min(...weighIns) - goalKg <= GOAL_LINE_MAX_GAP_KG && goalKg - Math.max(...weighIns) <= GOAL_LINE_MAX_GAP_KG;

  return (
    <Card>
      <h2 className="card-title">Weight trend ({weightUnit(units)})</h2>
      <div className="mb-3 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-dot" /> Daily weigh-in</span>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full bg-brand" /> 7-day average</span>
        <span className="flex items-center gap-1.5">
          {goalNear && <span className="w-4 border-t-2 border-dashed border-streak" />} Goal {formatWeight(goalKg, units)}
        </span>
      </div>
      <div className="h-56" />
    </Card>
  );
}

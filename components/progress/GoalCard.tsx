import { CircleCheck, Flag, Gauge, Hourglass } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatYearDate } from "@/lib/dates";
import type { PaceBadge, Projection } from "@/lib/progress";
import type { UnitSystem } from "@/lib/types";
import { formatWeight } from "@/lib/units";

const LOOK = {
  on_track: { icon: CircleCheck, className: "bg-pale text-link" },
  reached: { icon: Flag, className: "bg-pale text-link" },
  adjust: { icon: Gauge, className: "bg-streak-tint text-streak-dark" },
  starting: { icon: Hourglass, className: "bg-inset text-muted" },
};

const BASIS = {
  plan: "Based on your calorie target and the meals you mark as eaten. Weigh-ins make it more exact.",
  blend: "Based on your plan and your weigh-ins so far.",
  scale: "Based on your weigh-ins.",
};

interface Props {
  badge: PaceBadge;
  projection: Projection;
  goalKg: number;
  units: UnitSystem;
  day: number;
  today: string;
}

export function GoalCard({ badge, projection, goalKg, units, day, today }: Props) {
  const { icon: Icon, className } = LOOK[badge.kind];
  const date = (key: string) => formatYearDate(key, today);
  const headline =
    projection.kind === "date" ? date(projection.date)
    : projection.kind === "reached" ? "You're there"
    : projection.kind === "maintaining" ? formatWeight(projection.currentKg, units)
    : "No date yet";
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${className}`}><Icon size={16} aria-hidden /> {badge.label}</span>
        <span className="text-sm tabular-nums text-muted">Day {day} of 30</span>
      </div>
      <p className="mt-2 text-[15px]">{badge.reason}</p>
      <p className="mt-4 text-sm text-muted">{projection.kind === "maintaining" ? "Holding your weight" : `Reaching ${formatWeight(goalKg, units)}`}</p>
      <p className="text-[34px] font-bold leading-tight tracking-tight tabular-nums">{headline}</p>
      {projection.kind === "date" && (
        <>
          <p className="mt-1 text-[15px] tabular-nums">
            About {formatWeight(projection.weeklyLossKg, units)} a week{projection.earliest < projection.latest && `, so between ${formatYearDate(projection.earliest, projection.date)} and ${formatYearDate(projection.latest, projection.date)}`}.
          </p>
          <p className="mt-2 text-sm text-muted">{BASIS[projection.basis]} It&apos;s an estimate, not a promise.</p>
        </>
      )}
      {projection.kind === "no_date" && <p className="mt-1 text-sm text-muted">Your recent pace is too slow or too mixed for an honest date. A few more weigh-ins will help.</p>}
    </Card>
  );
}

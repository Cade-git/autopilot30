import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import type { Consistency } from "@/lib/progress";

export function ConsistencyCard({ week }: { week: Consistency }) {
  const rows = [["Meals", week.meals], ["Steps", week.steps], ["Water", week.water]] as const;
  return (
    <Card>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="card-title">This week</h2>
          <p className="mt-0.5 text-sm text-muted">Last 7 days</p>
        </div>
        <p className="text-[34px] font-bold leading-none tracking-tight tabular-nums">{week.score === null ? "0%" : `${week.score}%`}</p>
      </div>
      <ul className="mt-4 space-y-3">
        {rows.map(([label, value]) => (
          <li key={label}>
            <p className="mb-1.5 flex justify-between text-[15px]">
              <span className="font-medium">{label}</span>
              <span className="tabular-nums text-muted">{value === null ? (label === "Water" ? "Optional, none logged" : "Nothing yet") : `${value}%`}</span>
            </p>
            <ProgressBar value={value ?? 0} max={100} label={`${label} this week`} className="h-1.5" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

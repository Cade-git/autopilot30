import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import type { DayChecklist } from "@/lib/progress";
import type { DailyLog, Targets, UnitSystem } from "@/lib/types";
import { formatWeight } from "@/lib/units";

export function checklistRows(c: DayChecklist, log: DailyLog | undefined, targets: Targets, units: UnitSystem) {
  const n = (v: number) => v.toLocaleString("en-US");
  return [
    { id: "meals", label: "Meals", done: c.mealsDone, detail: `${c.mealsEaten} of ${c.mealsTotal} eaten` },
    { id: "steps", label: "Steps", done: c.stepsDone, detail: `${n(log?.steps ?? 0)} / ${n(targets.stepTarget)}` },
    {
      id: "weigh-in",
      label: "Morning Weigh-In",
      done: c.weighInDone,
      detail: log?.weightKg === undefined ? "Not yet" : `Logged ${formatWeight(log.weightKg, units)}`,
    },
  ];
}

export function DailyChecklist({ rows }: { rows: ReturnType<typeof checklistRows> }) {
  return (
    <Card className="!py-1">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => document.getElementById(r.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="flex min-h-14 w-full items-center gap-2.5 text-left"
            >
              <CheckCircle done={r.done} />
              <span className="flex-1 whitespace-nowrap font-medium">{r.label}{r.done && <span className="sr-only"> (done)</span>}</span>
              <span className="whitespace-nowrap text-sm tabular-nums text-muted">{r.detail}</span>
              <ChevronRight size={16} className="text-slate-300" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

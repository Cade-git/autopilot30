import { Check } from "lucide-react";
import type { DayChecklist } from "@/lib/progress";
import type { DailyLog, Targets, UnitSystem } from "@/lib/types";
import { formatWeight } from "@/lib/units";

export function checklistRows(c: DayChecklist, log: DailyLog | undefined, targets: Targets, units: UnitSystem) {
  const n = (v: number) => v.toLocaleString("en-US");
  return [
    { id: "meals", label: "Meals", done: c.mealsDone, detail: `${c.mealsEaten} of ${c.mealsTotal} eaten`, share: c.mealsEaten / c.mealsTotal },
    { id: "steps", label: "Steps", done: c.stepsDone, detail: `${n(log?.steps ?? 0)} / ${n(targets.stepTarget)}`, share: (log?.steps ?? 0) / targets.stepTarget },
    {
      id: "weigh-in",
      label: "Morning Weigh-In",
      done: c.weighInDone,
      detail: log?.weightKg === undefined ? "Not yet" : `Logged ${formatWeight(log.weightKg, units)}`,
      share: 0,
    },
  ];
}

const R = 19;
const AROUND = 2 * Math.PI * R;

/** Three rings that fill through the day. Tapping one jumps to its card. */
export function DailyChecklist({ rows }: { rows: ReturnType<typeof checklistRows> }) {
  return (
    <ul className="grid grid-cols-3 rounded-card border border-line bg-white py-1 shadow-card">
      {rows.map((r) => {
        const share = r.done ? 1 : Math.min(r.share, 0.97);
        return (
          <li key={r.id} className="border-line [&+li]:border-l">
            <button
              type="button"
              onClick={() => document.getElementById(r.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="flex w-full flex-col items-center gap-1 px-1 py-3 text-center"
            >
              <span className={`relative grid size-12 place-items-center rounded-full transition-colors ${r.done ? "bg-action text-white" : ""}`}>
                {r.done ? (
                  <Check size={22} strokeWidth={3} className="animate-pop" aria-hidden />
                ) : (
                  <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
                    <circle cx="24" cy="24" r={R} fill="none" stroke="#EDEDF1" strokeWidth="6" />
                    {share > 0 && (
                      <circle cx="24" cy="24" r={R} fill="none" stroke="#007AFF" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${share * AROUND} ${AROUND}`} className="transition-[stroke-dasharray] duration-300" />
                    )}
                  </svg>
                )}
              </span>
              <span className="text-sm font-semibold leading-tight">{r.id === "weigh-in" ? "Weigh-in" : r.label}{r.done && <span className="sr-only"> (done)</span>}</span>
              <span className="text-xs tabular-nums text-muted">{r.detail.replace("Logged ", "")}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

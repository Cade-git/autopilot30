"use client";

import { useMemo, useState } from "react";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { LoggedFood } from "@/lib/logic/loggedFood";
import { SLOT_LABEL } from "@/lib/plan";
import { formatPortion } from "@/lib/portions";
import { ateOutError, rebalance, rebalanceNote } from "@/lib/rebalance";
import type { AteOut } from "@/lib/rebalance";
import type { DailyPlan, MealSlot, Targets } from "@/lib/types";
import { parseNumber } from "@/lib/units";

/** Rough sizes for when nobody knows. */
const GUESSES = [["Light", 450, 25], ["Regular", 800, 35], ["Big", 1200, 45]] as const;
const chip = (on: boolean) => `min-h-11 min-w-11 rounded-full px-4 text-sm font-semibold ${on ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`;

interface Props {
  day: DailyPlan;
  foods: readonly LoggedFood[];
  targets: Targets;
  /** The planned meal to start with. */
  initialSlot?: MealSlot;
  onSave: (meal: AteOut) => void;
  onClose: () => void;
}

/** Log a meal that wasn't in the plan and see at once how the rest of the day adjusts. */
export function AteOutSheet({ day, foods, targets, initialSlot, onSave, onClose }: Props) {
  const open = day.meals.filter((m) => !m.eaten);
  const [slot, setSlot] = useState<MealSlot | undefined>(() => (open.find((m) => m.slot === initialSlot) ?? open.find((m) => m.slot !== "snack") ?? open[0])?.slot);
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [tried, setTried] = useState(false);
  const calories = parseNumber(kcal);
  const proteinG = parseNumber(protein);
  const error = ateOutError({ calories, proteinG });
  const result = useMemo(
    () => (error ? null : rebalance(day, foods, targets, { calories: calories!, proteinG: proteinG!, slot }, "preview")),
    [day, foods, targets, calories, proteinG, slot, error],
  );

  return (
    <Sheet title="What did you eat?" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (error) return setTried(true);
          onSave({ calories: calories!, proteinG: proteinG!, slot });
        }}
      >
        <p className="text-sm text-muted">No problem. Log it and the rest of your day adjusts.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Not sure? Pick a size">
          {GUESSES.map(([label, k, p]) => (
            <button key={label} type="button" aria-pressed={kcal === String(k) && protein === String(p)} onClick={() => { setKcal(String(k)); setProtein(String(p)); }} className={chip(kcal === String(k) && protein === String(p))}>
              {label} · {k.toLocaleString("en-US")}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <NumberField label="Calories" unit="kcal" value={kcal} onChange={setKcal} error={tried ? error?.calories : null} />
          <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} error={tried ? error?.proteinG : null} />
        </div>
        {open.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-medium">Instead of</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Which planned meal it replaced">
              {open.map((m) => (
                <button key={m.slot} type="button" aria-pressed={slot === m.slot} onClick={() => setSlot(m.slot)} className={chip(slot === m.slot)}>{SLOT_LABEL[m.slot]}</button>
              ))}
              <button type="button" aria-pressed={!slot} onClick={() => setSlot(undefined)} className={chip(!slot)}>Nothing, it was extra</button>
            </div>
          </div>
        )}
        {result && (
          <div className="space-y-2 rounded-control bg-inset p-3 text-sm" aria-live="polite">
            {result.changes.length > 0 && (
              <ul className="space-y-1">
                {result.changes.map((c) => (
                  <li key={c.slot} className="flex justify-between gap-3 tabular-nums">
                    <span className="font-semibold">{SLOT_LABEL[c.slot]}</span>
                    <span className="text-muted">{c.from === c.to ? `${formatPortion(c.to)}, no change` : `${formatPortion(c.from)} to ${formatPortion(c.to)}`}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted">{rebalanceNote(result, targets)}</p>
          </div>
        )}
        <Button type="submit">Rebalance my day</Button>
      </form>
    </Sheet>
  );
}

"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { formatMealMacroLine } from "@/components/meals/macroFormat";
import { Collapse } from "@/components/ui/Collapse";
import { SlidingPills } from "@/components/ui/SlidingPills";
import type { PairSplit } from "@/lib/batch";
import type { MealTable } from "@/lib/household";
import { scaleMealMacros } from "@/lib/logic";
import { bestSplitCount, formatScaleFreeQty, portionStepText, VISUAL_GUIDE, type Eater, type PortionMode } from "@/lib/portionCues";
import { formatPortion } from "@/lib/portions";
import type { Meal, PlannedMeal } from "@/lib/types";

interface Props {
  meal: Meal;
  /** Servings on this person's plate. */
  portion?: number;
  batchRole?: PlannedMeal["batchRole"];
  /** What the saved plate is for, such as "tomorrow's lunch". */
  leftoverLabel?: string;
  /** Calories this meal is meant to supply today. Decides how a full batch is split. */
  slotBudgetKcal?: number;
  /** For a dinner that is cooked for two: tomorrow's plate and how to share the two out. */
  pair?: PairSplit;
  /** Whose plate it is. Without it no top-up is suggested. */
  eater?: Eater;
  /** Everybody who eats this meal. The recipe then opens at the amount for all of them. */
  table?: MealTable | null;
}

/** Ingredients and steps, shared by the Today card, the 30-day plan and the meal library. */
export function MealDetails(props: Props) {
  const [open, setOpen] = useState(false);
  if (props.batchRole !== "leftover") return <Recipe {...props} />;
  return (
    <div className="animate-fade border-t border-line pt-3 text-[15px]">
      <p className="rounded-[18px] bg-pale px-4 py-3 text-sm font-semibold text-link">Leftover from last night (1 saved portion). Reheat until steaming hot (165°F). If it sat out more than 2 hours, throw it out.</p>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 flex min-h-11 items-center gap-1 text-sm font-semibold text-action">
        {open ? "Hide the full recipe" : "Show the full recipe"}
        <ChevronDown size={16} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <Collapse open={open}><Recipe {...props} /></Collapse>
    </div>
  );
}

function Recipe({ meal, portion = 1, batchRole, leftoverLabel, slotBudgetKcal, pair, eater, table }: Props) {
  const cook = batchRole === "cook";
  const [mode, setMode] = useState<PortionMode | "table">(table ? "table" : cook ? "two" : "one");
  const [guide, setGuide] = useState(false);

  const servings = meal.recipeServings ?? 1;
  // A planned serving of a person's own recipe can hold more or less than one of the recipe's.
  const whole = servings / (meal.servingScale ?? 1);
  const batch = bestSplitCount(whole, portion, meal.calories, slotBudgetKcal ?? portion * meal.calories, eater);
  const shares = cook && pair ? pair.shares : ([1, 1] as [number, number]);
  const two = cook && pair ? portion + pair.savedPortion : portion * 2;
  const cooked = { one: portion, two, batch: whole, table: table?.total ?? portion }[mode];
  const eaten = { one: portion, two: (two * shares[0]) / (shares[0] + shares[1]), batch: whole / batch.splits, table: portion }[mode];
  const eatersOf = table ? 1 + table.plates.filter((p) => !p.meal).length : 1;
  const modes = table ? [
    { id: "table" as const, label: `For ${eatersOf}${table.saved ? " + lunch" : ""}` },
    { id: "one" as const, label: "Just my plate" },
  ] : [
    { id: "one" as const, label: "1 plate" },
    { id: "two" as const, label: "2 (save 1)" },
    ...(servings >= 3 ? [{ id: "batch" as const, label: `Full batch (${Math.round(servings)})` }] : []),
  ];
  const planned = slotBudgetKcal !== undefined && (mode === "batch" || (mode === "two" && !cook));

  return (
    <div className="animate-fade space-y-4 border-t border-line pt-3 text-[15px]">
      <Dish meal={meal} size="full" className="size-40" />
      {(servings > 1 || cook || table) && (
        <SlidingPills
          items={modes}
          value={mode}
          onChange={setMode}
          layoutId={`portion-mode-${meal.id}`}
          ariaLabel="How much to cook"
          role="radiogroup"
          className="w-full"
          itemClassName="min-w-0 px-1.5 text-[13px]"
        />
      )}
      <p className="text-[13px] tabular-nums text-muted">Your plate: {formatMealMacroLine(scaleMealMacros(meal, eaten))}</p>
      <div>
        <h4 className="mb-1 text-sm font-semibold">Ingredients for {{ one: "1 plate", two: "2 plates", batch: "the full batch", table: `${eatersOf} ${eatersOf === 1 ? "plate" : "plates"}${table?.saved ? " and tomorrow's lunch" : ""}` }[mode]}</h4>
        <ul className="divide-y divide-line">
          {meal.ingredients.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 py-1.5">
              <span className="min-w-0">{i.name}</span>
              <span className="max-w-[56%] shrink-0 text-right tabular-nums text-muted">{formatScaleFreeQty(i, i.qty * cooked)}</span>
            </li>
          ))}
        </ul>
        {planned && <p className="mt-1 text-[13px] text-muted">Your grocery list covers {cook ? "2 plates" : "1 plate"} of this, so check that you have enough.</p>}
      </div>
      <div>
        <h4 className="mb-1 text-sm font-semibold">Steps</h4>
        <ol className="list-decimal space-y-1 pl-5 marker:text-muted">
          {meal.steps.map((s, n) => <li key={n}>{s}</li>)}
        </ol>
      </div>
      <div className="rounded-[18px] bg-pale px-4 py-3" aria-live="polite">
        <h4 className="text-sm font-semibold text-link">How to portion</h4>
        <p className="mt-0.5">{mode === "table" ? tableText(table!, portion) : portionStepText(meal, mode, batch.splits, leftoverLabel ?? (cook ? "tomorrow's lunch" : "tomorrow"), shares)}</p>
        {mode === "batch" && batch.addOnHint && <p className="mt-1 text-sm text-muted">{batch.addOnHint}</p>}
        <p className="mt-1 text-xs text-muted">Hand and cup sizes are estimates. Use a scale or measuring cups if you want exact amounts.</p>
      </div>
      <div>
        <button type="button" aria-expanded={guide} onClick={() => setGuide(!guide)} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-action">
          No scale? Visual guide
          <ChevronDown size={16} className={`transition-transform duration-200 ${guide ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <Collapse open={guide}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pb-1 text-sm">
            {VISUAL_GUIDE.map(([hand, amount]) => (
              <div key={hand} className="contents"><dt className="font-medium">{hand}</dt><dd className="text-muted">{amount}</dd></div>
            ))}
          </dl>
        </Collapse>
      </div>
    </div>
  );
}

/** Who gets how much, when everybody eats from one pan. */
function tableText(table: MealTable, portion: number): string {
  const shares = [`you get ${formatPortion(portion)}`, ...table.plates.filter((p) => !p.meal).map((p) => `${p.name} gets ${formatPortion(p.portion)}`)];
  const text = shares.length > 1 ? `${shares.slice(0, -1).join(", ")} and ${shares.at(-1)}` : shares[0];
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.${table.saved ? ` Save ${formatPortion(table.saved)} in the fridge for tomorrow's lunch.` : ""}`;
}

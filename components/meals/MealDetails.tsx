import { Dish } from "@/components/meals/Dish";
import { formatMealMacroLine } from "@/components/meals/macroFormat";
import { scaleMealMacros } from "@/lib/logic";
import { formatPortion, scaleIngredient } from "@/lib/portions";
import type { Meal } from "@/lib/types";
import { formatQty } from "@/lib/units";

/** Ingredients and steps, shared by the Today card and the meal library. */
export function MealDetails({ meal, portion = 1 }: { meal: Meal; portion?: number }) {
  return (
    <div className="animate-fade space-y-4 border-t border-line pt-3 text-[15px]">
      <Dish meal={meal} size="full" className="size-40" />
      <p className="text-[13px] tabular-nums text-muted">{formatMealMacroLine(scaleMealMacros(meal, portion))}</p>
      <div>
        <h4 className="mb-1 text-sm font-semibold">Ingredients ({formatPortion(portion, meal.servingScale)})</h4>
        <ul className="divide-y divide-line">
          {meal.ingredients.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 py-1.5">
              <span>{i.name}</span>
              <span className="shrink-0 tabular-nums text-muted">{formatQty(scaleIngredient(i, portion), i.unit)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h4 className="mb-1 text-sm font-semibold">Steps</h4>
        <ol className="list-decimal space-y-1 pl-5 marker:text-muted">
          {meal.steps.map((s, n) => <li key={n}>{s}</li>)}
        </ol>
      </div>
    </div>
  );
}

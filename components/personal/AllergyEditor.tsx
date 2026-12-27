"use client";

import { Plus, X } from "lucide-react";
import { thinSlots } from "@/lib/mealFit";
import { ALLERGEN_LABEL, ALLERGENS, LABEL_NOTE, MAX_CUSTOM_ALLERGENS, normalizeAllergies, normalizeCustomAllergens, type Allergen } from "@/lib/logic/allergens";
import type { CustomRecipe } from "@/lib/logic/customRecipes";
import { SLOT_PLURAL } from "@/lib/logic/personal";
import { mealsForPlan, passesDietFilter } from "@/lib/plan";
import type { DietPreference, MealSlot } from "@/lib/types";
import { Chip } from "./Chip";

export interface AllergyValue {
  allergies: Allergen[];
  customAllergens: string[];
  /** Typed but not added yet. Whoever saves must call `typedAllergies`, because phones don't always leave the box first. */
  typed: string;
}

/** The answer with anything still in the text box added. */
export const typedAllergies = ({ allergies, customAllergens, typed }: AllergyValue) =>
  ({ allergies, customAllergens: normalizeCustomAllergens([...customAllergens, typed]) });

/** Allergy chips and a box for anything else, with a heads-up when few meals are left. */
export function AllergyEditor({ value, onChange, diet, slots, foodDislikes, customRecipes }: {
  value: AllergyValue;
  onChange: (next: Partial<AllergyValue>) => void;
  diet: DietPreference;
  slots: readonly MealSlot[];
  foodDislikes?: readonly string[];
  customRecipes?: readonly CustomRecipe[];
}) {
  const { allergies, customAllergens, typed } = value;
  const thin = thinSlots(mealsForPlan(customRecipes).filter((m) => passesDietFilter(m, diet)), slots, typedAllergies(value), foodDislikes);
  const empty = thin.filter((t) => t.left === 0);
  const few = thin.filter((t) => t.left > 0);

  const add = () => {
    if (typed.trim()) onChange({ ...typedAllergies(value), typed: "" });
  };

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Allergies" className="flex flex-wrap gap-2">
        {ALLERGENS.map((a) => {
          const on = allergies.includes(a);
          return (
            <Chip key={a} on={on} onClick={() => onChange({ allergies: normalizeAllergies(on ? allergies.filter((x) => x !== a) : [...allergies, a]) })}>
              {ALLERGEN_LABEL[a]}
            </Chip>
          );
        })}
        {customAllergens.map((term) => (
          <button
            key={term}
            type="button"
            aria-label={`Remove ${term}`}
            onClick={() => onChange({ customAllergens: customAllergens.filter((t) => t !== term) })}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-pale px-4 text-sm font-semibold text-link"
          >
            {term} <X size={16} aria-hidden />
          </button>
        ))}
      </div>
      {customAllergens.length < MAX_CUSTOM_ALLERGENS && (
        <div className="flex gap-2">
          <input
            value={typed}
            onChange={(e) => onChange({ typed: e.target.value })}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
            maxLength={80}
            aria-label="Another allergy"
            placeholder="Another allergy"
            className="min-h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-[16px] text-ink"
          />
          <button type="button" onClick={add} aria-label="Add allergy" className="btn-sheen grid size-11 shrink-0 place-items-center rounded-full border border-line">
            <Plus size={20} aria-hidden />
          </button>
        </div>
      )}
      {few.length > 0 && (
        <p role="status" className="rounded-control bg-inset p-3 text-sm">
          That leaves few {few.map((t) => SLOT_PLURAL[t.slot]).join(" and ")}, so you&apos;ll see the same ones more often. Adding your own recipes helps.
        </p>
      )}
      {empty.length > 0 && (
        <p role="status" className="rounded-control bg-inset p-3 text-sm">
          None of our {empty.map((t) => SLOT_PLURAL[t.slot]).join(" or ")} are safe with all of these, so we&apos;ll leave {empty.length > 1 ? "those" : "that"} out and make your other meals bigger. Add your own recipes under Meals to fill the gap.
        </p>
      )}
      <p className="text-sm text-muted">{LABEL_NOTE}</p>
    </div>
  );
}

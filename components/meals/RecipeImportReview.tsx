"use client";

import { AlertTriangle, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { SlidingPills } from "@/components/ui/SlidingPills";
import {
  emptyRecipeDraft,
  ESTIMATED_MACROS_NOTE,
  guessAisle,
  looksLikeRecipeInstruction,
  MAX_CUSTOM_RECIPES,
  MAX_INGREDIENTS,
  MIN_CALORIES,
  MIN_SERVINGS,
  newCustomRecipeId,
  normalizeDraft,
  recommendPortionMultiplier,
  RECIPE_SLOTS,
  servingsUnclear,
  SLOT_SHARE,
  withServings,
  type CustomRecipe,
  type ParsedRecipeDraft,
  type RecipeDraft,
  type RecipeSource,
} from "@/lib/logic/customRecipes";
import { toNumber } from "@/lib/logic/ingredientLine";
import { splitSummary } from "@/lib/portionCues";
import { recipeWarnings } from "@/lib/logic/recipeFit";
import { SLOT_LABEL } from "@/lib/plan";
import type { Aisle, MealSlot } from "@/lib/types";

const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink";

/** Where an imported recipe came from. The link has already been checked: https only, and nothing hidden in it. */
export function RecipeCredit({ sourceUrl, creatorHandle, siteName }: { sourceUrl?: string; creatorHandle?: string; siteName?: string }) {
  const from = creatorHandle || siteName;
  if (!sourceUrl && !from) return null;
  const text = `Recipe from ${from ?? "this link"}`;
  if (!sourceUrl) return <p className="text-sm text-muted">{text}</p>;
  return (
    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-1.5 text-sm font-semibold text-link">
      <span className="truncate">{text}</span>
      <ExternalLink size={14} className="shrink-0" aria-hidden />
    </a>
  );
}

interface Row { key: number; name: string; qty: string; unit: string; aisle: Aisle }

/** Text fields keep what was typed. Turning it into numbers waits until it is used, so "1." and an empty box are fine. */
function toForm(draft: ParsedRecipeDraft) {
  const d = normalizeDraft(draft);
  return {
    title: d.title, slot: d.slot, steps: d.steps.join("\n"),
    servings: String(d.servings), prepMinutes: String(d.prepMinutes),
    calories: String(d.calories), proteinG: String(d.proteinG), carbs: String(d.carbs), fat: String(d.fat), fiber: String(d.fiber),
    rows: d.ingredients.map((i, key): Row => ({ key, name: i.name, qty: String(i.qty), unit: i.unit, aisle: i.aisle })),
  };
}
type Form = ReturnType<typeof toForm>;

/** The numbers a portion and the grocery list are made from, and the least each can be. The clean-up before saving would raise anything lower. */
const LEAST = { servings: MIN_SERVINGS, calories: MIN_CALORIES, proteinG: 0, carbs: 0, fat: 0, fiber: 0 };
const NUMBERS = Object.keys(LEAST) as (keyof typeof LEAST)[];

/** A review closed without saving, to open again just as it was left. */
export interface UnsavedReview { form: Form; answered: boolean; ownMacros: boolean }

/** What an empty title and an empty first ingredient offer as an example. */
const EXAMPLE = toForm(emptyRecipeDraft());

/**
 * The form a recipe opens with. A blank recipe starts with nothing written in its title or its first ingredient: the
 * examples show as placeholders, so nothing can be saved until both are typed. Its steps start as two real lines to
 * keep or change, and the numbers with their starting values: whatever is saved has been on the screen.
 */
export function openingForm(draft: ParsedRecipeDraft, blank: boolean): Form {
  const form = toForm(draft);
  return blank ? { ...form, title: "", rows: form.rows.slice(0, 1).map((row) => ({ ...row, name: "" })) } : form;
}

/**
 * Whether a form has enough to save: a title, at least one ingredient, at least one step, and every number the portions
 * come from. Without one of them the clean-up before saving would write in an example nobody saw. It also drops an
 * "ingredient" that reads as a step.
 */
export function hasEnoughToSave(form: Pick<Form, "title" | "rows" | "steps" | keyof typeof LEAST>): boolean {
  return !!form.title.trim() && !!form.steps.trim() && NUMBERS.every((key) => (amount(form[key]) ?? -1) >= LEAST[key]) && form.rows.some((row) => row.name.trim() && !looksLikeRecipeInstruction(row.name.trim()));
}

/** "1/2", "1 1/2" and "0,5" as numbers. Undefined for anything else. */
function amount(raw: string): number | undefined {
  const text = raw.trim();
  const value = text ? toNumber(text) : Number.NaN;
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

const fromForm = (form: Form): ParsedRecipeDraft => normalizeDraft({
  title: form.title, slot: form.slot,
  servings: amount(form.servings), prepMinutes: amount(form.prepMinutes),
  calories: amount(form.calories), proteinG: amount(form.proteinG), carbs: amount(form.carbs), fat: amount(form.fat), fiber: amount(form.fiber),
  ingredients: form.rows.map((row) => ({ name: row.name, qty: amount(row.qty) ?? 1, unit: row.unit.trim(), aisle: row.aisle })),
  steps: form.steps.split("\n").map((s) => s.trim()).filter(Boolean),
});

/** A number the recipe can't be saved without. An empty or too small one is marked at once, and the words wait until the field is left: clearing it to type another moves nothing. */
function NumberInput({ label, value, least, inputMode = "numeric", describedBy, onChange, onLeave }: {
  label: string; value: string; least: number; inputMode?: "numeric" | "decimal"; describedBy?: string; onChange: (value: string) => void; onLeave?: () => void;
}) {
  const id = useId();
  const [left, setLeft] = useState(false);
  const number = amount(value);
  const missing = number === undefined || number < least;
  const hint = missing && left ? id : undefined;
  return (
    <div>
      <label className="block text-sm font-medium">{label}
        <input
          className={`${field} mt-1 ${missing ? "!border-streak !bg-streak-tint" : ""}`}
          inputMode={inputMode}
          value={value}
          aria-invalid={missing || undefined}
          aria-describedby={[describedBy, hint].filter(Boolean).join(" ") || undefined}
          onChange={(e) => { setLeft(false); onChange(e.target.value); }}
          onBlur={() => { setLeft(true); onLeave?.(); }}
        />
      </label>
      {hint && <p id={hint} className="mt-0.5 text-caption text-streak-dark">{number === undefined ? "Add a number to save." : `Enter ${least} or more to save.`}</p>}
    </div>
  );
}

export function RecipeReview({ state, draft, note, source, kept, onClose, onSave }: {
  state: ReadyState;
  draft: ParsedRecipeDraft | RecipeDraft | CustomRecipe;
  note: string;
  source: RecipeSource;
  kept?: UnsavedReview;
  /** Given what was typed when the form was changed and not saved. */
  onClose: (unsaved?: UnsavedReview) => void;
  onSave: (recipe: CustomRecipe, addToWeek: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const saved = "id" in draft && draft.id.startsWith("cr-") ? draft : null;
  // Typed in from nothing: "Start a blank recipe" is the only way to a new recipe that nobody read from anywhere.
  const [opened] = useState(() => openingForm(draft, source === "manual" && !saved));
  const [form, setForm] = useState(kept?.form ?? opened);
  const imported = "missingInfo" in draft ? draft : null;
  const credit: { sourceUrl?: string; creatorHandle?: string; siteName?: string } = "slot" in draft && ("sourceUrl" in draft || "creatorHandle" in draft || "siteName" in draft)
    ? { sourceUrl: draft.sourceUrl, creatorHandle: draft.creatorHandle, siteName: draft.siteName }
    : {};
  const estimated = source !== "manual" || note === ESTIMATED_MACROS_NOTE;

  const recipe = useMemo(() => fromForm(form), [form]);
  const multiplier = recommendPortionMultiplier(recipe, state.targets.calorieTarget, state.targets.proteinFloorG);
  const warnings = recipeWarnings(recipe, state.foodDislikes, state.profile.dietPreference);
  const recipes = state.customRecipes ?? [];
  const full = recipes.length >= MAX_CUSTOM_RECIPES && !recipes.some((r) => r.id === saved?.id);
  const canSave = !busy && !full && hasEnoughToSave(form);

  const [noServings] = useState(() => !saved && source !== "manual" && servingsUnclear(draft));
  const [answered, setAnswered] = useState(kept?.answered ?? false);
  const [ownMacros, setOwnMacros] = useState(kept?.ownMacros ?? false);
  const split = splitSummary(recipe, state.targets.calorieTarget * SLOT_SHARE[recipe.slot], { dislikes: state.foodDislikes, diet: state.profile.dietPreference });

  /** Nobody knew how many plates it makes, so the calories are worked out again for the number they give. Leaving the field as it is says our guess is right. */
  function setServings(raw: string) {
    const servings = amount(raw);
    const known = !!servings && servings >= MIN_SERVINGS;
    if (noServings) setAnswered(known);
    if (!noServings || !known || ownMacros) return set("servings", raw);
    const { calories, proteinG, carbs, fat, fiber } = withServings(draft, servings);
    setForm((cur) => ({ ...cur, servings: raw, calories: String(calories), proteinG: String(proteinG), carbs: String(carbs), fat: String(fat), fiber: String(fiber) }));
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((cur) => ({ ...cur, [key]: value }));
  const setRow = (key: number, change: Partial<Row>) =>
    setForm((cur) => ({ ...cur, rows: cur.rows.map((row) => (row.key === key ? { ...row, ...change } : row)) }));
  // Keys follow the order the rows were made in, so an imported row keeps its "check this" mark while it is edited.
  const unclear = useMemo(() => {
    const notes = (imported?.missingInfo ?? []).filter((m) => /amount|quantit|how much/i.test(m)).map((m) => m.toLowerCase());
    return new Set((imported?.ingredients ?? []).flatMap((i, key) => (notes.some((n) => n.includes(i.name.toLowerCase())) ? [key] : [])));
  }, [imported]);

  async function save(addToWeek: boolean) {
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await onSave({
        id: saved?.id ?? newCustomRecipeId(),
        ...recipe,
        source,
        portionMultiplier: multiplier,
        ...(credit.sourceUrl ? { sourceUrl: credit.sourceUrl } : {}),
        ...(credit.creatorHandle ? { creatorHandle: credit.creatorHandle } : {}),
        ...(credit.siteName ? { siteName: credit.siteName } : {}),
        ...(saved?.pinned ? { pinned: true } : {}),
        createdAt: saved?.createdAt ?? now,
        updatedAt: now,
      }, addToWeek);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="Review recipe"
      onClose={() => onClose(JSON.stringify(form) === JSON.stringify(opened) ? undefined : { form, answered, ownMacros })}
      footer={
        // The main button stays in reach under a long form. Only one, so a keyboard still leaves room to type.
        <>
          {full && (
            <p role="alert" className="rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
              You have {MAX_CUSTOM_RECIPES} saved recipes, which is the limit. Delete one in My Recipes to save this one.
            </p>
          )}
          {saved ? (
            <Button data-keyboard-action="" disabled={!canSave} onClick={() => void save(false)}>Save recipe</Button>
          ) : (
            <Button data-keyboard-action="" disabled={!canSave} onClick={() => void save(true)}>Save and add to this week</Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {estimated && <p className="rounded-control bg-pale px-3 py-2 text-sm text-link">{ESTIMATED_MACROS_NOTE}</p>}
        {note && note !== ESTIMATED_MACROS_NOTE && <p className="rounded-control bg-pale px-3 py-2 text-sm text-link">{note}</p>}
        <RecipeCredit {...credit} />

        {imported && (imported.missingInfo.length > 0 || imported.confidence < 0.5) && (
          <div className="rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} className="shrink-0 text-streak-dark" aria-hidden />Check these before you cook</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {imported.confidence < 0.5 && <li>Parts of this were hard to make out</li>}
              {imported.missingInfo.map((m) => <li key={m} className="first-letter:uppercase">{m}</li>)}
            </ul>
          </div>
        )}

        <label className="block text-sm font-medium">Title
          <input className={`${field} mt-1 placeholder:text-muted`} maxLength={80} placeholder={EXAMPLE.title} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </label>
        {/* The same four-way switch as Eating-Out Rescue, with the same names. */}
        <div className="text-sm font-medium">
          <span aria-hidden>Meal slot</span>
          <SlidingPills
            items={RECIPE_SLOTS.map((slot) => ({ id: slot, label: SLOT_LABEL[slot] }))}
            value={form.slot}
            onChange={(slot: MealSlot) => set("slot", slot)}
            layoutId="recipe-review-slot"
            ariaLabel="Meal slot"
            role="radiogroup"
            className="mt-1 w-full"
            itemClassName="min-w-0 px-1 text-caption sm:text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="Servings it makes" inputMode="decimal" value={form.servings} least={LEAST.servings} describedBy={noServings && !answered ? "servings-nudge" : undefined} onChange={setServings} onLeave={() => setServings(form.servings)} />
          <label className="block text-sm font-medium">Total minutes
            <input className={`${field} mt-1`} inputMode="numeric" value={form.prepMinutes} onChange={(e) => set("prepMinutes", e.target.value)} />
          </label>
        </div>
        {noServings && !answered && (
          <p id="servings-nudge" className="rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
            Servings weren&apos;t listed. Enter how many bowls or plates this recipe makes so we can size your portion.
          </p>
        )}

        <fieldset>
          <legend className="text-sm font-medium">Ingredients for the whole recipe</legend>
          <ul className="mt-1 space-y-2">
            {form.rows.map((row, i) => (
              <li key={row.key}>
                {/* On the narrowest phones the name has the first row to itself: it is the one field that must be filled, and it is not cut to a few letters. */}
                <div className="flex flex-wrap gap-1.5">
                  <input aria-label={`Amount of ingredient ${i + 1}`} className={`${field} !w-14 shrink-0 !px-2 text-center ${unclear.has(row.key) ? "!border-streak !bg-streak-tint" : ""}`} inputMode="decimal" value={row.qty} onChange={(e) => setRow(row.key, { qty: e.target.value })} />
                  <input aria-label={`Unit of ingredient ${i + 1}`} className={`${field} !w-[68px] shrink-0 !px-2`} maxLength={12} autoCapitalize="none" value={row.unit} onChange={(e) => setRow(row.key, { unit: e.target.value })} />
                  <input aria-label={`Ingredient ${i + 1}`} className={`${field} min-w-0 flex-1 placeholder:text-muted max-[359px]:order-first max-[359px]:basis-full`} maxLength={60} placeholder={i === 0 ? EXAMPLE.rows[0]?.name : undefined} value={row.name} onChange={(e) => setRow(row.key, { name: e.target.value, aisle: guessAisle(e.target.value) })} />
                  <button type="button" aria-label={`Remove ${row.name || "ingredient"}`} onClick={() => set("rows", form.rows.filter((r) => r.key !== row.key))} className="grid size-11 shrink-0 place-items-center rounded-full text-muted max-[359px]:ml-auto">
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                {unclear.has(row.key) && <p className="mt-0.5 text-caption text-streak-dark">Amount not stated. Check this one.</p>}
              </li>
            ))}
          </ul>
          {form.rows.length < MAX_INGREDIENTS && (
            <Button size="md" variant="neutral" className="mt-2" onClick={() => set("rows", [...form.rows, { key: Math.max(-1, ...form.rows.map((r) => r.key), (imported?.ingredients.length ?? 0) - 1) + 1, name: "", qty: "1", unit: "count", aisle: "pantry_frozen" }])}>
              <Plus size={16} aria-hidden />
              Add ingredient
            </Button>
          )}
        </fieldset>

        <label className="block text-sm font-medium">Steps, one per line
          <textarea
            className="mt-1 block min-h-[150px] w-full rounded-inner border border-line bg-surface px-3 py-3 text-base"
            value={form.steps}
            onChange={(e) => set("steps", e.target.value)}
          />
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Nutrition per serving{estimated && <span className="ml-2 rounded-full bg-pale px-2 py-0.5 text-xs font-semibold text-link">Estimated</span>}</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {([["calories", "Calories"], ["proteinG", "Protein g"], ["carbs", "Carbs g"], ["fat", "Fat g"], ["fiber", "Fiber g"]] as const).map(([key, label]) => (
              <NumberInput key={key} label={label} value={form[key]} least={LEAST[key]} onChange={(value) => { setOwnMacros(true); set(key, value); }} />
            ))}
          </div>
        </fieldset>

        <div className="rounded-inner bg-pale px-4 py-3">
          <p className="text-sm font-semibold text-link">{split.title}</p>
          <p className="mt-1 text-xs text-muted">
            {split.detail}
          </p>
          {split.addOnHint && <p className="mt-1 text-xs text-muted">{split.addOnHint}</p>}
        </div>
        {warnings.length > 0 && (
          <ul className="space-y-1.5 rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">
            {warnings.map((w) => (
              <li key={w.text}>{w.text}.{w.swap && <span className="text-muted"> {w.swap}</span>}</li>
            ))}
            <li className="text-muted">You can still save it. We won&apos;t put it on your plan unless you add it yourself.</li>
          </ul>
        )}
        <AllergenNote />
        {!saved && <Button variant="neutral" disabled={!canSave} onClick={() => void save(false)}>Save recipe</Button>}
      </div>
    </Sheet>
  );
}

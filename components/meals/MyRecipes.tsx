"use client";

import { Camera, ClipboardPaste } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { compressRecipeImage } from "@/lib/compressImage";
import {
  emptyRecipeDraft,
  ESTIMATED_MACROS_NOTE,
  ESTIMATED_SERVINGS_NOTE,
  formatMultiplier,
  formatRecipeIngredient,
  newCustomRecipeId,
  normalizeDraft,
  parseRecipeIngredientDraftLine,
  markEstimatedServings,
  parseRecipeText,
  recommendPortionMultiplier,
  RECIPE_SLOTS,
  type CustomRecipe,
  type ParsedRecipeDraft,
  type RecipeSource,
} from "@/lib/logic/customRecipes";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { isRecipePhotoPublicEnabled } from "@/lib/recipePhoto";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";

const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-[16px] text-ink";

export function MyRecipes({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const photoEnabled = isRecipePhotoPublicEnabled();
  const [mode, setMode] = useState<"photo" | "paste" | "manual">(photoEnabled ? "photo" : "paste");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<ParsedRecipeDraft | null>(null);
  const [source, setSource] = useState<RecipeSource>("manual");
  const recipes = state.customRecipes ?? [];
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];

  async function parse(payload: { text?: string; imageBase64?: string; mimeType?: string }, nextSource: RecipeSource) {
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/recipes/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = res.ok ? await res.json() as { recipe?: unknown; note?: string } : null;
      setDraft(normalizeDraft(payload.text ? markEstimatedServings(normalizeDraft(json?.recipe ?? emptyRecipeDraft()), payload.text) : (json?.recipe ?? emptyRecipeDraft())));
      setSource(nextSource);
      setNote(json?.note ?? "");
    } catch {
      setDraft(payload.text ? parseRecipeText(payload.text) : emptyRecipeDraft());
      setSource(nextSource);
      setNote(payload.text ? ESTIMATED_MACROS_NOTE : "Could not reach the parser. Edit this draft and save it.");
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressRecipeImage(file);
      await parse({ imageBase64: compressed.base64, mimeType: "image/jpeg" }, "photo");
    } catch {
      setBusy(false);
      toast("Could not read that photo. Try another, or paste the recipe.");
    }
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-3 rounded-[22px]">
        <h2 className="font-serif text-lg font-medium">Add a recipe</h2>
        <p className="text-sm text-muted">{photoEnabled ? "Photo, paste, or type it in." : "Paste or type it in."} You can edit everything before it joins your 30-day plan.</p>
        <div className="grid gap-2">
          {(photoEnabled
            ? ([["photo", "Add by Photo"], ["paste", "Paste recipe text"], ["manual", "Manual entry"]] as const)
            : ([["paste", "Paste recipe text"], ["manual", "Manual entry"]] as const)
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`flex min-h-11 min-w-11 items-center justify-center rounded-full px-4 text-sm font-semibold ${mode === id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {photoEnabled && mode === "photo" && (
          <label className="glass relative flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[22px] border border-dashed border-line px-4 py-5 text-center transition-transform duration-150 active:scale-[0.99]">
            <Camera size={22} aria-hidden />
            <span className="text-sm font-semibold">Take or choose a recipe photo</span>
            <span className="text-xs text-muted">Camera or photo library</span>
            <input
              type="file"
              accept="image/*"
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => void onPhoto(e.target.files?.[0])}
            />
          </label>
        )}

        {mode === "paste" && (
          <div className="space-y-2">
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder="Paste the recipe title, ingredients, and steps"
              className="min-h-[140px] w-full rounded-[18px] border border-line bg-surface px-3 py-3 text-[16px]"
            />
            <Button data-keyboard-action="" disabled={busy || paste.trim().length < 3} onClick={() => void parse({ text: paste }, "paste")}>
              <ClipboardPaste size={18} aria-hidden />
              Read recipe text
            </Button>
          </div>
        )}

        {mode === "manual" && (
          <Button onClick={() => { setDraft(emptyRecipeDraft()); setSource("manual"); setNote(""); }}>
            Start a blank recipe
          </Button>
        )}
        {busy && <p className="text-sm text-muted">Reading recipe…</p>}
      </Card>

      {!recipes.length && (
        <EmptyState
          icon={<Camera size={22} />}
          title="No saved recipes yet"
          body={photoEnabled ? "Add a photo, paste, or type a recipe. You can edit everything before it joins swaps and your 30-day plan." : "Paste or type a recipe. You can edit everything before it joins swaps and your 30-day plan."}
        />
      )}
      <ul className="space-y-2">
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <Card className="space-y-2 rounded-[22px]">
              <p className="text-xs text-muted">{SLOT_LABEL[recipe.slot]} · {formatMultiplier(recipe.portionMultiplier)} plan fit</p>
              <p className="card-title">{recipe.title}</p>
              <p className="text-sm tabular-nums text-muted">{recipe.calories} kcal · {recipe.proteinG} g protein · {recipe.prepMinutes} min</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="md"
                  onClick={() => {
                    const before = day.meals.map((meal) => ({
                      slot: meal.slot,
                      mealId: meal.mealId,
                      swapCount: meal.swapCount,
                      eaten: meal.eaten,
                      fastFoodOrderId: meal.fastFoodOrderId,
                    }));
                    const slot = app.placeMeal(day.date, recipe.id);
                    if (!slot) {
                      toast("Already on today's plan.");
                      return;
                    }
                    const prior = before.find((meal) => meal.slot === slot);
                    toast(`Added as today's ${SLOT_LABEL[slot].toLowerCase()}.`, prior ? {
                      actionLabel: "Undo",
                      onAction: () => app.restorePlannedMeal(day.date, slot, prior),
                    } : undefined);
                  }}
                >
                  Use for today
                </Button>
                <Button size="md" variant="neutral" onClick={() => { setDraft(recipe); setSource(recipe.source); setNote(""); }}>Edit</Button>
                <Button size="md" variant="neutral" onClick={() => void app.deleteCustomRecipe(recipe.id)}>Delete</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {draft && (
        <RecipeReview
          draft={draft}
          note={note}
          calorieTarget={state.targets.calorieTarget}
          proteinFloorG={state.targets.proteinFloorG}
          onClose={() => setDraft(null)}
          onSave={async (recipe) => {
            const failure = await app.saveCustomRecipe(recipe);
            if (failure) toast("Saved on this device. Sign in to keep it on every device.");
            else toast("Recipe saved and added to your plan options.");
            setDraft(null);
          }}
          source={source}
        />
      )}
    </div>
  );
}

function RecipeReview({
  draft,
  note,
  calorieTarget,
  proteinFloorG,
  source,
  onClose,
  onSave,
}: {
  draft: ParsedRecipeDraft | CustomRecipe;
  note: string;
  calorieTarget: number;
  proteinFloorG: number;
  source: RecipeSource;
  onClose: () => void;
  onSave: (recipe: CustomRecipe) => Promise<void>;
}) {
  const [form, setForm] = useState(() => normalizeDraft(draft));
  const multiplier = useMemo(
    () => recommendPortionMultiplier(form, calorieTarget, proteinFloorG),
    [calorieTarget, form, proteinFloorG],
  );
  const [busy, setBusy] = useState(false);

  function set<K extends keyof ParsedRecipeDraft>(key: K, value: ParsedRecipeDraft[K]) {
    setForm((cur) => ({ ...cur, [key]: value }));
  }

  return (
    <Sheet title="Review recipe" onClose={onClose}>
      <div className="space-y-3">
        {(source === "paste" || note === ESTIMATED_MACROS_NOTE) && (
          <p className="rounded-[16px] bg-pale px-3 py-2 text-sm text-link">{ESTIMATED_MACROS_NOTE}</p>
        )}
        {(form.servingsEstimated || form.reviewNotes?.includes(ESTIMATED_SERVINGS_NOTE)) && (
          <p className="rounded-[16px] bg-pale px-3 py-2 text-sm text-link">{ESTIMATED_SERVINGS_NOTE}</p>
        )}
        {(form.reviewNotes ?? []).filter((item) => item !== ESTIMATED_MACROS_NOTE && item !== ESTIMATED_SERVINGS_NOTE).map((item) => (
          <p key={item} className="rounded-[16px] bg-pale px-3 py-2 text-sm text-link">{item}</p>
        ))}
        {note && note !== ESTIMATED_MACROS_NOTE && (
          <p className="rounded-[16px] bg-pale px-3 py-2 text-sm text-link">{note}</p>
        )}
        <label className="block text-sm font-medium">Title
          <input className={`${field} mt-1`} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </label>
        <label className="block text-sm font-medium">Meal slot
          <select className={`${field} mt-1`} value={form.slot} onChange={(e) => set("slot", e.target.value as MealSlot)}>
            {RECIPE_SLOTS.map((slot) => <option key={slot} value={slot}>{SLOT_LABEL[slot]}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-medium">Servings
            <input className={`${field} mt-1`} inputMode="decimal" value={form.servings} onChange={(e) => set("servings", Number(e.target.value) || 1)} />
          </label>
          <label className="block text-sm font-medium">Prep minutes
            <input className={`${field} mt-1`} inputMode="numeric" value={form.prepMinutes} onChange={(e) => set("prepMinutes", Number(e.target.value) || 1)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {([["calories", "Calories"], ["proteinG", "Protein g"], ["carbs", "Carbs g"], ["fat", "Fat g"], ["fiber", "Fiber g"]] as const).map(([key, label]) => (
            <label key={key} className="block text-sm font-medium">{label}
              <input className={`${field} mt-1`} inputMode="numeric" value={form[key]} onChange={(e) => set(key, Number(e.target.value) || 0)} />
            </label>
          ))}
        </div>
        <label className="block text-sm font-medium">Ingredients, one per line
          <textarea
            className="mt-1 min-h-[110px] w-full rounded-[18px] border border-line bg-surface px-3 py-3 text-[16px]"
            value={form.ingredients.map((i) => formatRecipeIngredient(i)).join("\n")}
            onChange={(e) => set("ingredients", e.target.value.split("\n").map((line) => parseRecipeIngredientDraftLine(line)).filter((i): i is NonNullable<typeof i> => !!i))}
          />
        </label>
        <label className="block text-sm font-medium">Steps, one per line
          <textarea
            className="mt-1 min-h-[110px] w-full rounded-[18px] border border-line bg-surface px-3 py-3 text-[16px]"
            value={form.steps.join("\n")}
            onChange={(e) => set("steps", e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))}
          />
        </label>
        <div className="rounded-[18px] bg-pale px-4 py-3">
          <p className="text-sm font-semibold text-link">Fit to plan: {formatMultiplier(multiplier)}</p>
          <p className="mt-1 text-xs text-muted">Recommended so this meal lands near your daily calories and 0.85 g/lb protein floor.</p>
        </div>
        <AllergenNote />
        <Button
          data-keyboard-action=""
          disabled={busy || !form.title.trim()}
          onClick={() => {
            setBusy(true);
            const now = new Date().toISOString();
            const existing = "id" in draft && typeof draft.id === "string" ? draft.id : "";
            void onSave({
              id: existing.startsWith("cr-") ? existing : newCustomRecipeId(),
              ...normalizeDraft(form),
              source,
              portionMultiplier: multiplier,
              createdAt: "createdAt" in draft && typeof draft.createdAt === "string" ? draft.createdAt : now,
              updatedAt: now,
            }).finally(() => setBusy(false));
          }}
        >
          Save recipe
        </Button>
      </div>
    </Sheet>
  );
}

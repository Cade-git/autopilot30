"use client";

import { ClipboardPaste, CookingPot, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { RecipeImportPanel, useImportStatus } from "./RecipeImport";
import { RecipeCredit, RecipeReview } from "./RecipeImportReview";
import {
  emptyRecipeDraft,
  ESTIMATED_MACROS_NOTE,
  formatMultiplier,
  parseRecipeText,
  type CustomRecipe,
  type ParsedRecipeDraft,
  type RecipeDraft,
  type RecipeSource,
} from "@/lib/logic/customRecipes";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";

export function MyRecipes({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { status, refresh } = useImportStatus();
  const canImport = !!status && (status.photo.enabled || status.video.enabled);
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<"paste" | "manual">("paste");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<ParsedRecipeDraft | RecipeDraft | CustomRecipe | null>(null);
  const [source, setSource] = useState<RecipeSource>("manual");
  const recipes = state.customRecipes ?? [];
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];

  async function parsePaste(text: string) {
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/recipes/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const json = res.ok ? await res.json() as { recipe?: unknown; note?: string } : null;
      setDraft(json?.recipe ? (json.recipe as RecipeDraft) : parseRecipeText(text));
      setSource("paste");
      setNote(json?.note ?? ESTIMATED_MACROS_NOTE);
      refresh();
    } catch {
      setDraft(parseRecipeText(text));
      setSource("paste");
      setNote(ESTIMATED_MACROS_NOTE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-3 rounded-[22px]">
        <h2 className="font-serif text-lg font-medium">Add a recipe</h2>
        <p className="text-sm text-muted">{canImport ? "Import it, paste it, or type it in." : "Paste or type it in."} You can edit everything before it joins your 30-day plan.</p>
        {canImport && (
          <Button onClick={() => { refresh(); setImporting(true); }}>
            <Sparkles size={18} aria-hidden />
            Import recipe
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {([["paste", "Paste text"], ["manual", "Type it in"]] as const).map(([id, label]) => (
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

        {mode === "paste" && (
          <div className="space-y-2">
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder="Paste the recipe title, ingredients, and steps"
              className="min-h-[140px] w-full rounded-[18px] border border-line bg-surface px-3 py-3 text-[16px]"
            />
            <Button variant={canImport ? "outline" : "primary"} data-keyboard-action="" disabled={busy || paste.trim().length < 3} onClick={() => void parsePaste(paste)}>
              <ClipboardPaste size={18} aria-hidden />
              Read recipe text
            </Button>
          </div>
        )}

        {mode === "manual" && (
          <Button variant={canImport ? "outline" : "primary"} onClick={() => { setDraft(emptyRecipeDraft()); setSource("manual"); setNote(""); }}>
            Start a blank recipe
          </Button>
        )}
        {busy && <p className="text-sm text-muted">Reading recipe…</p>}
      </Card>

      {!recipes.length && (
        <EmptyState
          icon={<CookingPot size={22} />}
          title="No saved recipes yet"
          body={canImport ? "Import, paste, or type a recipe. You can edit everything before it joins swaps and your 30-day plan." : "Paste or type a recipe. You can edit everything before it joins swaps and your 30-day plan."}
        />
      )}
      <ul className="space-y-2">
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <Card className="space-y-2 rounded-[22px]">
              <p className="text-xs text-muted">{SLOT_LABEL[recipe.slot]} · {formatMultiplier(recipe.portionMultiplier)} plan fit</p>
              <p className="card-title">{recipe.title}</p>
              <p className="text-sm tabular-nums text-muted">{recipe.calories} kcal · {recipe.proteinG} g protein · {recipe.prepMinutes} min</p>
              <RecipeCredit sourceUrl={recipe.sourceUrl} creatorHandle={recipe.creatorHandle} />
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

      {importing && status && (
        <Sheet title="Import recipe" onClose={() => setImporting(false)}>
          <RecipeImportPanel
            status={status}
            savedCount={recipes.length}
            onChecked={refresh}
            onDraft={(recipe, from) => {
              setImporting(false);
              setDraft(recipe);
              setSource(from);
              setNote(ESTIMATED_MACROS_NOTE);
            }}
          />
        </Sheet>
      )}

      {draft && (
        <RecipeReview
          state={state}
          draft={draft}
          note={note}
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

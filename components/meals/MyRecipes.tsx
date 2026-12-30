"use client";

import { ClipboardPaste, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { RecipeDislikeNote } from "./DislikeNotes";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { ImportConsentPrompt } from "./ImportConsentPrompt";
import { canImportRecipes, RecipeImportPanel, useImportStatus } from "./RecipeImport";
import { RecipeCredit, RecipeReview } from "./RecipeImportReview";
import { RecipePlanControl } from "./RecipePlanControl";
import { dayName, useAddToWeek } from "./useAddToWeek";
import {
  emptyRecipeDraft,
  ESTIMATED_MACROS_NOTE,
  SLOT_SHARE,
  markEstimatedServings,
  parseRecipeText,
  type CustomRecipe,
  type ParsedRecipeDraft,
  type RecipeDraft,
  type RecipeSource,
} from "@/lib/logic/customRecipes";
import { recipesForPlan } from "@/lib/logic/recipePlan";
import { importSources } from "@/lib/recipeImport";
import { VISIT_HEADER, visitId } from "@/lib/visitId";
import { currentDayNumber, SLOT_LABEL } from "@/lib/plan";
import { splitSummary } from "@/lib/portionCues";
import { useApp } from "@/lib/store";

export function MyRecipes({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { status, checked, refresh } = useImportStatus();
  const canImport = canImportRecipes(status);
  const [justSaved, setJustSaved] = useState(false);
  /** Where the saved recipe landed. Said in the import sheet, which would cover a toast. */
  const [landed, setLanded] = useState("");
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<"paste" | "manual">("paste");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<ParsedRecipeDraft | RecipeDraft | CustomRecipe | null>(null);
  const [source, setSource] = useState<RecipeSource>("manual");
  const [consentPrompt, setConsentPrompt] = useState<"import" | "paste" | null>(null);
  const addToWeek = useAddToWeek();
  const recipes = state.customRecipes ?? [];
  // Disliked foods have their own note, so this is only about the eating style.
  const fitsStyle = new Set(recipesForPlan(recipes, state.profile.dietPreference, []).map((r) => r.id));
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];

  async function parsePaste(text: string) {
    if (app.accountUser && app.currentConsent === false) {
      setConsentPrompt("paste");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/recipes/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json", [VISIT_HEADER]: visitId() },
        body: JSON.stringify({ text }),
      });
      if (res.status === 403) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        if (body?.error === "consent_required") {
          setConsentPrompt("paste");
          return;
        }
      }
      const json = res.ok ? await res.json() as { recipe?: unknown; note?: string } : null;
      setDraft(json?.recipe ? (json.recipe as RecipeDraft) : markEstimatedServings(parseRecipeText(text), text));
      setSource("paste");
      setNote(json?.note ?? ESTIMATED_MACROS_NOTE);
      refresh();
    } catch {
      setDraft(markEstimatedServings(parseRecipeText(text), text));
      setSource("paste");
      setNote(ESTIMATED_MACROS_NOTE);
    } finally {
      setBusy(false);
    }
  }

  const openImport = () => {
    if (app.accountUser && app.currentConsent === false) {
      setConsentPrompt("import");
      return;
    }
    refresh();
    setJustSaved(false);
    setImporting(true);
  };
  const startBlank = () => { setDraft(emptyRecipeDraft()); setSource("manual"); setNote(""); };

  return (
    <div className="space-y-3">
      <Card className="space-y-3 rounded-[22px]">
        <h2 className="font-serif text-lg font-medium">{recipes.length ? "Add a recipe" : "Add your first favorite recipe"}</h2>
        {!recipes.length && <p className="text-sm">Save the meals you already love, and we can plan your week around them.</p>}
        <p className="text-sm text-muted">{status && canImport ? `Bring it from ${importSources(status)}, or type it in.` : "Paste or type it in."} You can edit everything before you save.</p>
        {!checked && <div role="status" aria-label="Loading" className="h-[52px] animate-pulse rounded-full bg-line" />}
        {canImport && (
          <Button onClick={openImport}>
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
            <p className="text-[13px] leading-5 text-muted">If you&apos;re signed in, we send the recipe text you paste to Anthropic (Claude) to read it, or to Google (Gemini) if Anthropic is not set up or Gemini is selected instead. If your text goes to Google, Google currently receives it through its unpaid Gemini API service and may use it to improve its products, and human reviewers may read it. <a href="/privacy" target="_blank" rel="noopener" className="relative z-10 -my-3 inline-flex min-h-11 items-center align-middle font-semibold text-link underline underline-offset-2">Privacy Policy</a></p>
          </div>
        )}

        {mode === "manual" && (
          <Button variant={canImport ? "outline" : "primary"} onClick={startBlank}>
            Start a blank recipe
          </Button>
        )}
        {busy && <p role="status" className="text-sm text-muted">Reading the recipe…</p>}
      </Card>

      <RecipePlanControl state={state} />

      <ul className="space-y-2">
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <Card className="space-y-2 rounded-[22px]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted">{SLOT_LABEL[recipe.slot]}, {splitSummary(recipe, state.targets.calorieTarget * SLOT_SHARE[recipe.slot]).short}</p>
                  <p className="card-title break-words">{recipe.title}</p>
                </div>
                <FavoriteMealButton mealId={recipe.id} name={recipe.title} />
              </div>
              {recipe.pinned && <p className="text-[13px] text-link">On your plan every week</p>}
              {!fitsStyle.has(recipe.id) && <p className="text-[13px] text-streak-dark">Not planned for you: it doesn&apos;t match your eating style.</p>}
              <p className="text-sm tabular-nums text-muted">{recipe.calories} kcal · {recipe.proteinG} g protein a serving · {recipe.prepMinutes} min</p>
              <RecipeCredit sourceUrl={recipe.sourceUrl} creatorHandle={recipe.creatorHandle} siteName={recipe.siteName} />
              <RecipeDislikeNote recipe={recipe} state={state} />
              <div className="flex flex-wrap gap-2">
                <Button size="md" onClick={() => addToWeek(recipe.id)}>Add to this week</Button>
                <Button
                  size="md"
                  variant="neutral"
                  onClick={() => {
                    const undo = app.rememberDay(day.date);
                    const slot = app.placeMeal(day.date, recipe.id);
                    if (!slot) return toast("Already on today's plan.");
                    toast(`Added as today's ${SLOT_LABEL[slot].toLowerCase()}.`, { actionLabel: "Undo", onAction: undo });
                  }}
                >
                  Use for today
                </Button>
                <Button size="md" variant="neutral" onClick={() => { setDraft(recipe); setSource(recipe.source); setNote(""); }}>Edit</Button>
                <Button size="md" variant="neutral" onClick={() => {
                  void app.deleteCustomRecipe(recipe.id);
                  toast("Recipe deleted.", { actionLabel: "Undo", onAction: () => void app.saveCustomRecipe({ ...recipe, updatedAt: new Date().toISOString() }) });
                }}>Delete</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {consentPrompt && (
        <ImportConsentPrompt
          onNotNow={() => setConsentPrompt(null)}
          onAgreed={() => {
            const next = consentPrompt;
            setConsentPrompt(null);
            if (next === "import") {
              refresh();
              setJustSaved(false);
              setImporting(true);
            } else {
              void parsePaste(paste);
            }
          }}
        />
      )}

      {importing && status && (
        <Sheet title="Import recipe" onClose={() => setImporting(false)}>
          {justSaved && landed && <p role="alert" className="mb-3 text-[15px] font-semibold text-action">{landed}</p>}
          <RecipeImportPanel
            status={status}
            savedCount={recipes.length}
            justSaved={justSaved}
            onDone={() => setImporting(false)}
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
          onSave={async (recipe, addNow) => {
            const planned = await app.saveCustomRecipe(recipe, { plan: !addNow });
            const imported = !("id" in draft) && source !== "manual" && source !== "paste";
            const line = planned ? `Saved, and on your plan for ${dayName(planned, app.today)}. Your grocery list is updated.` : "";
            if (addNow) addToWeek(recipe.id);
            else if (imported) setLanded(line);
            else if (planned) toast(line);
            else if (source === "manual" || source === "paste") toast("Recipe saved.");
            setDraft(null);
            // Someone adding their twenty favorites goes straight on to the next one.
            if (imported && !addNow) { setJustSaved(true); setImporting(true); }
          }}
          source={source}
        />
      )}
    </div>
  );
}

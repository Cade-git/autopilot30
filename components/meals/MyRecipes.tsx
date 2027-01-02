"use client";

import { ClipboardPaste, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { SlotIcon } from "./Dish";
import { DotLine } from "./DotLine";
import { RecipeDislikeNote } from "./DislikeNotes";
import { FavoriteMealButton } from "./FavoriteMealButton";
import { heldReview, keepEditing, type HeldReview } from "./heldReview";
import { ImportConsentPrompt } from "./ImportConsentPrompt";
import { canImportRecipes, useImportStatus } from "./importStatus";
import { RecipeCredit } from "./RecipeCredit";
import { RecipeImportPanel, RecipeReview, useImportPanel } from "./recipeParts";
import { RecipePlanControl, useRebuildOnTop } from "./RecipePlanControl";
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
import { currentDayNumber, eatenSlot, SLOT_LABEL } from "@/lib/plan";
import { splitSummary } from "@/lib/portionCues";
import { useApp } from "@/lib/store";

const QUIET = "inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition-transform duration-press active:scale-[0.978]";

/** Names a button in the list by its own words and then its recipe, so each row's buttons can be told apart. */
const namedFor = (recipeId: string, action: string) => ({
  id: `recipe-${recipeId}-${action}`,
  "aria-labelledby": `recipe-${recipeId}-${action} recipe-${recipeId}-title`,
});

/**
 * How the add card is drawn: one of the two ways of typing a recipe in, once it is picked, and until then only the
 * buttons that lead to them. The same with no recipes saved as with twenty, so the card's buttons are never under the tab bar.
 */
export function addCardMode(chosen: "paste" | "manual" | null): "paste" | "manual" | null {
  return chosen;
}

export function MyRecipes({ state }: { state: ReadyState }) {
  const app = useApp();
  const router = useRouter();
  const toast = useToast();
  const { status, checked, refresh } = useImportStatus();
  const canImport = canImportRecipes(status);
  const [justSaved, setJustSaved] = useState(false);
  /** Where the saved recipe landed. Said in the import sheet, which would cover a toast. */
  const [landed, setLanded] = useState("");
  const [importing, setImporting] = useState(false);
  const importHere = useImportPanel(importing, () => setImporting(false));
  /** Null until one is picked. Until then the card shows only its buttons, so the recipes come next. */
  const [chosen, setChosen] = useState<"paste" | "manual" | null>(null);
  const pasteField = useRef<HTMLTextAreaElement>(null);
  const blankWrap = useRef<HTMLDivElement>(null);
  /** A recipe saved a moment ago, to bring its card into view once it is drawn. */
  const added = useRef<string | null>(null);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<ParsedRecipeDraft | RecipeDraft | CustomRecipe | null>(null);
  const [source, setSource] = useState<RecipeSource>("manual");
  /** A review that was closed without saving, once "Keep editing" opens it again. */
  const [reopened, setReopened] = useState<HeldReview | null>(null);
  const held = useSyncExternalStore(heldReview.subscribe, heldReview.get, () => null);
  if (held && held !== reopened) {
    setReopened(held);
    setDraft(held.draft);
    setSource(held.source);
    setNote(held.note);
  }
  useEffect(() => { if (held) heldReview.set(null); }, [held]);
  const [consentPrompt, setConsentPrompt] = useState<"import" | "paste" | null>(null);
  const addToWeek = useAddToWeek();
  const recipes = state.customRecipes ?? [];
  // Disliked foods have their own note, so this is only about the eating style.
  const fitsStyle = new Set(recipesForPlan(recipes, state.profile.dietPreference, []).map((r) => r.id));
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];
  const mode = addCardMode(chosen);
  const controlOnTop = useRebuildOnTop(state);

  useEffect(() => {
    // Once the review has closed: until then it covers the list, and the add card above has not folded yet.
    if (!added.current || draft) return;
    const card = document.getElementById(`recipe-${added.current}`);
    if (!card) return;
    added.current = null;
    card.scrollIntoView({ block: "center" });
  }, [recipes, draft]);

  /** Opens one of the two ways in from the short card, and puts the cursor where the next thing is typed or pressed. */
  function choose(next: "paste" | "manual") {
    setChosen(next);
    window.requestAnimationFrame(() => (next === "paste" ? pasteField.current : blankWrap.current?.querySelector("button"))?.focus());
  }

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
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <Card className="space-y-3 md:max-w-xl">
        <h2 className="font-serif text-lg font-medium">{recipes.length ? "Add a recipe" : "Add your first favorite recipe"}</h2>
        {!recipes.length && <p className="text-sm">Save the meals you already love, and we can plan your week around them.</p>}
        {!checked && <div role="status" aria-label="Loading" className="h-[52px] animate-pulse rounded-full bg-line" />}
        {canImport && (
          <Button onClick={openImport}>
            <Sparkles size={18} aria-hidden />
            Import recipe
          </Button>
        )}
        {mode ? (
          <SlidingPills
            items={[{ id: "paste", label: "Paste text" }, { id: "manual", label: "Type it in" }]}
            value={mode}
            onChange={setChosen}
            layoutId="recipe-add-mode"
            ariaLabel="Add a recipe"
            role="group"
            className="w-full"
          />
        ) : (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Add a recipe">
            <Button variant="neutral" size="md" className="!px-2" onClick={() => choose("paste")}>Paste text</Button>
            <Button variant="neutral" size="md" className="!px-2" onClick={() => choose("manual")}>Type it in</Button>
          </div>
        )}

        {mode === "paste" && (
          <div className="space-y-2">
            <textarea
              ref={pasteField}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              aria-label="Paste the recipe title, ingredients, and steps"
              placeholder="Paste the recipe title, ingredients, and steps"
              className="block min-h-[132px] w-full rounded-inner border border-line bg-surface px-3 py-3 text-base placeholder:text-muted"
            />
            {/* Right under the field it is about and above the button that sends it, so it is read before the press. */}
            <p className="text-caption text-muted">If you&apos;re signed in, we send the recipe text you paste to Anthropic (Claude) to read it. <a href="/privacy" target="_blank" rel="noopener" className="relative z-10 -my-3 inline-flex min-h-11 items-center align-middle font-semibold text-link underline underline-offset-2">Privacy Policy</a></p>
            <Button variant={canImport ? "outline" : "primary"} data-keyboard-action="" disabled={busy || paste.trim().length < 3} onClick={() => void parsePaste(paste)}>
              <ClipboardPaste size={18} aria-hidden />
              Read recipe text
            </Button>
          </div>
        )}

        {mode === "manual" && (
          <div ref={blankWrap}>
            <Button variant={canImport ? "outline" : "primary"} onClick={startBlank}>
              Start a blank recipe
            </Button>
          </div>
        )}
        {busy && <p role="status" className="text-sm text-muted">Reading the recipe…</p>}
        {/* Under what was just opened, so the control that was tapped does not move away from the finger. */}
        {mode && <p className="text-sm text-muted">{status && canImport ? `Bring it from ${importSources(status)}, or type it in.` : "Paste or type it in."} You can edit everything before you save.</p>}
      </Card>

      <div className="space-y-3">
      {controlOnTop && <RecipePlanControl state={state} />}

      <ul className="space-y-2 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-start md:max-lg:gap-3 md:max-lg:space-y-0">
        {recipes.map((recipe) => (
          <li key={recipe.id} id={`recipe-${recipe.id}`} className="scroll-mb-[var(--content-bottom)] scroll-mt-20">
            <Card className="space-y-2">
              <div className="flex items-start gap-3">
                <span className="photo-well grid size-12 shrink-0 place-items-center rounded-control text-link/60 ring-1 ring-black/[0.06]" aria-hidden>
                  <SlotIcon slot={recipe.slot} size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-micro text-muted">{SLOT_LABEL[recipe.slot]}, {splitSummary(recipe, state.targets.calorieTarget * SLOT_SHARE[recipe.slot]).short}</p>
                  <p id={`recipe-${recipe.id}-title`} className="card-title break-words font-serif">{recipe.title}</p>
                </div>
                <span className="-mr-2 -mt-1 shrink-0"><FavoriteMealButton mealId={recipe.id} name={recipe.title} /></span>
              </div>
              {recipe.pinned && <p className="text-caption text-link">On your plan every week</p>}
              {!fitsStyle.has(recipe.id) && <p className="text-caption text-streak-dark">Not planned for you: it doesn&apos;t match your eating style.</p>}
              <DotLine className="text-sm tabular-nums text-muted" items={[`${recipe.calories} kcal`, `${recipe.proteinG} g protein a serving`, `${recipe.prepMinutes} min`]} />
              <RecipeCredit sourceUrl={recipe.sourceUrl} creatorHandle={recipe.creatorHandle} siteName={recipe.siteName} />
              <RecipeDislikeNote recipe={recipe} state={state} />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2 min-[360px]:grid-cols-2">
                <Button {...namedFor(recipe.id, "week")} size="md" variant="outline" onClick={() => addToWeek(recipe.id)}>Add to this week</Button>
                <Button
                  {...namedFor(recipe.id, "today")}
                  size="md"
                  variant="neutral"
                  onClick={() => {
                    const eaten = eatenSlot(day, recipe.id);
                    if (eaten) return toast(`You already ate today's ${SLOT_LABEL[eaten].toLowerCase()}.`);
                    const undo = app.rememberDay(day.date);
                    const slot = app.placeMeal(day.date, recipe.id);
                    if (!slot) return toast("Already on today's plan.");
                    toast(`Added as today's ${SLOT_LABEL[slot].toLowerCase()}.`, { actionLabel: "Undo", onAction: undo });
                  }}
                >
                  Use for today
                </Button>
              </div>
              {/* The two rare actions keep their words and their size to tap, and stop competing with the two above. */}
              <div className="-mx-2 -mb-2 flex items-center justify-between">
                <button type="button" {...namedFor(recipe.id, "edit")} className={QUIET} onClick={() => { setDraft(recipe); setSource(recipe.source); setNote(""); }}>
                  <Pencil size={16} strokeWidth={1.75} aria-hidden />
                  Edit
                </button>
                <button type="button" {...namedFor(recipe.id, "delete")} className={QUIET} onClick={() => {
                  const undos = state.plan.filter((d) => d.date >= app.today && d.meals.some((m) => m.mealId === recipe.id && !m.eaten)).map((d) => app.rememberDay(d.date));
                  void app.deleteCustomRecipe(recipe.id);
                  toast("Recipe deleted.", {
                    actionLabel: "Undo",
                    onAction: () => {
                      // The recipe first, so the days it goes back to know it.
                      void app.saveCustomRecipe({ ...recipe, updatedAt: new Date().toISOString() }, { plan: false });
                      undos.forEach((undo) => undo());
                    },
                  });
                }}>
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                  Delete
                </button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {!controlOnTop && <RecipePlanControl state={state} />}
      </div>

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

      {importHere && status && (
        <Sheet title="Import recipe" onClose={() => setImporting(false)}>
          {justSaved && landed && <p role="alert" className="mb-3 text-body-sm font-semibold text-link">{landed}</p>}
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
          kept={reopened?.kept}
          onClose={(unsaved) => {
            setDraft(null);
            setReopened(null);
            if (unsaved) toast("Recipe not saved.", { actionLabel: "Keep editing", onAction: () => keepEditing({ draft, source, note, kept: unsaved }, router) });
          }}
          onSave={async (recipe, addNow) => {
            const planned = await app.saveCustomRecipe(recipe, { plan: !addNow });
            const imported = !("id" in draft) && source !== "manual" && source !== "paste";
            // A new recipe's card is brought into view, unless the import sheet is about to open again over it.
            if (!("id" in draft) && (!imported || addNow)) added.current = recipe.id;
            setChosen(null);
            setReopened(null);
            // The next paste starts in an empty box. Editing a saved recipe leaves what is waiting there alone.
            if (source === "paste" && !("id" in draft)) setPaste("");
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

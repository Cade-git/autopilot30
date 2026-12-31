"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { failureText, useToast } from "@/components/ui/Toast";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { recipeGapText, recipePlanMode, recipesForPlan, type RecipePlanMode } from "@/lib/logic/recipePlan";
import { slotsFor } from "@/lib/plan";
import { useApp } from "@/lib/store";

const MODES = [["off", "Off"], ["mix", "Mix"], ["only", "Only"]] as const;
const WHAT: Record<RecipePlanMode, string> = {
  off: "Your plan uses EasyLean meals only.",
  mix: "Some of your recipes every week, with EasyLean meals around them.",
  only: "Your recipes wherever they fit, up to twice a week each.",
};

/** Marks a planned meal that is the person's own. */
export function YourRecipeBadge({ mealId }: { mealId: string }) {
  return isCustomRecipeId(mealId) ? <Pill tone="brand">Your recipe</Pill> : null;
}

/** The control has something to ask for: recipes changed since the week was made, and the plan uses them. */
export function recipeRebuildPending(state: Pick<ReadyState, "customRecipes" | "recipePlanMode" | "recipesChanged">): boolean {
  const count = state.customRecipes?.length ?? 0;
  return count > 0 && !!state.recipesChanged && recipePlanMode(state.recipePlanMode, count) !== "off";
}

/**
 * Whether the control goes above the content of its screen: only when it has something to ask for as the screen opens.
 * Decided once, so the card never moves while someone is using it or the list beside it.
 */
export function useRebuildOnTop(state: Pick<ReadyState, "customRecipes" | "recipePlanMode" | "recipesChanged">): boolean {
  const [onTop] = useState(() => recipeRebuildPending(state));
  return onTop;
}

/** "Use My Recipes in my plan": the choice, what is still missing, and the one button that makes the week again. */
export function RecipePlanControl({ state, children }: { state: ReadyState; children?: ReactNode }) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState<"mode" | "week" | null>(null);
  const recipes = state.customRecipes ?? [];
  const mode = recipePlanMode(state.recipePlanMode, recipes.length);
  const usable = recipesForPlan(recipes, state.profile.dietPreference, state.foodDislikes);
  const skipped = recipes.length - usable.length;
  const gap = mode === "only" ? recipeGapText(usable, slotsFor(state.profile.mealsPerDay), recipes.length) : null;
  if (!recipes.length) return null;

  async function run(kind: "mode" | "week", work: () => ReturnType<typeof app.rebuildWeek>) {
    if (busy) return;
    setBusy(kind);
    const failure = await work();
    setBusy(null);
    toast(failure ? failureText(failure) : "Your plan is updated. Meals you've eaten stay as they were.");
  }

  return (
    <Card className="space-y-3">
      <h2 className="card-title">Use My Recipes in my plan</h2>
      <SlidingPills
        items={MODES.map(([id, label]) => ({ id, label }))}
        value={mode}
        onChange={(next) => { if (next !== mode || !state.recipePlanMode) void run("mode", () => app.setRecipePlanMode(next)); }}
        layoutId="recipe-plan-mode"
        ariaLabel="Use My Recipes in my plan"
        role="radiogroup"
        className="w-full"
      />
      <AllergenNote />
      <div className="space-y-1.5 text-sm text-muted" aria-live="polite">
        <p>{WHAT[mode]}</p>
        {gap && <p className="font-semibold text-link">{gap}</p>}
        {mode !== "off" && skipped > 0 && (
          <p>{skipped === 1 ? "1 recipe is left out because it doesn't" : `${skipped} recipes are left out because they don't`} match your eating style or foods you avoid.</p>
        )}
        {mode !== "off" && state.recipesChanged && <p className="text-ink">Your recipes changed. Rebuild your week to use them.</p>}
      </div>
      {children}
      {mode !== "off" && (
        <Button variant={state.recipesChanged ? "primary" : "neutral"} size="md" className="w-full" disabled={!!busy} onClick={() => void run("week", app.rebuildWeek)}>
          <RefreshCw size={16} className={busy ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
          {busy ? "Rebuilding…" : "Rebuild week"}
        </Button>
      )}
    </Card>
  );
}

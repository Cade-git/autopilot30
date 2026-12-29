"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { failureText, NEEDS_LIKES, useToast } from "@/components/ui/Toast";
import { dislikesOnPlate, hasSomethingToPlan } from "@/lib/dislikedPlan";
import { customRecipesToMeals, type CustomRecipe } from "@/lib/logic/customRecipes";
import { dislikesIn, nameDislikes } from "@/lib/logic/foodPrefs";
import { useApp } from "@/lib/store";
import type { AppState, PlannedMeal } from "@/lib/types";

/** On a meal that is still planned although it has a disliked food in it. Shows nothing on every other meal. */
export function DislikedMealNote({ planned, state, action = true }: { planned: PlannedMeal; state: AppState; action?: boolean }) {
  const app = useApp();
  const toast = useToast();
  const found = dislikesOnPlate(planned, state.foodDislikes);
  const canSwap = useMemo(() => found.length > 0 && hasSomethingToPlan(state), [found.length, state]);
  if (!found.length) return null;
  const text = `Contains ${nameDislikes(found)} (on your dislikes)`;
  if (!action) return <span className="block text-sm text-streak">{text}</span>;
  return (
    <div className="mt-3 space-y-2 rounded-control bg-inset p-3 text-sm">
      <p className="font-semibold">{text}</p>
      {canSwap ? (
        <Button size="md" variant="neutral" onClick={() => toast(app.swapOutDisliked() ? "Swapped your upcoming meals that contained foods on your dislikes." : NEEDS_LIKES)}>Swap it out</Button>
      ) : (
        <>
          <p className="text-muted">{NEEDS_LIKES}</p>
          <Link href="/settings" className="flex min-h-11 items-center font-semibold text-action">Edit my foods</Link>
        </>
      )}
    </div>
  );
}

/** On a saved recipe that is kept out of the plan, with the way back. */
export function RecipeDislikeNote({ recipe, state }: { recipe: CustomRecipe; state: AppState }) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [meal] = customRecipesToMeals([recipe]);
  const found = meal ? dislikesIn(meal, state.foodDislikes) : [];
  if (!found.length) return null;

  async function remove() {
    setBusy(true);
    await app.saveFoodPrefs((state.foodDislikes ?? []).filter((d) => !found.includes(d)), state.foodLikes ?? []);
    const failure = await app.flushFoodPrefPlan();
    setBusy(false);
    toast(failure ? failureText(failure) : `Took ${nameDislikes(found)} off your dislikes.`);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
      <p>Not planned, contains {nameDislikes(found)} (on your dislikes)</p>
      <button type="button" disabled={busy} onClick={() => void remove()} className="min-h-11 font-semibold text-action">
        {found.length > 1 ? "Remove these dislikes" : "Remove this dislike"}
      </button>
    </div>
  );
}

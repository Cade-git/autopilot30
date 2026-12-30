"use client";

import { ChevronRight, CookingPot, Store } from "lucide-react";
import { useState } from "react";
import type { ReadyState } from "@/components/layout/AppScreen";
import { OrderFinder } from "@/components/meals/OrderFinder";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { weekdayOf } from "@/lib/dates";
import { roomFor } from "@/lib/kitchen";
import { ESTIMATES } from "@/lib/offPlan";
import { SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { MealSlot } from "@/lib/types";

/** One tap for a meal that wasn't the planned one. Nothing is logged food by food. */
export function OffPlanSheet({ state, date, slot, onClose }: { state: ReadyState; date: string; slot: MealSlot; onClose: () => void }) {
  const app = useApp();
  const toast = useToast();
  const [view, setView] = useState<"start" | "orders" | "recipes">("start");
  const name = SLOT_LABEL[slot].toLowerCase();
  const past = date < app.today;
  const recipes = state.customRecipes ?? [];

  function done(what: { orderId: string } | { mealId: string }) {
    app.ateSomethingElse(date, slot, what);
    onClose();
    toast(past ? `Got it. ${weekdayOf(date)} is updated.` : "Got it. The rest of today is adjusted to fit.", { actionLabel: "Undo", onAction: () => app.undoOffPlan(date, slot) });
  }

  const row = "btn-sheen flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[18px] border border-line px-4 py-2 text-left";
  return (
    <Sheet title={view === "orders" ? "What did you order?" : view === "recipes" ? "Which recipe?" : "I ate something else"} onClose={onClose}>
      {view === "start" && (
        <div className="space-y-2">
          <p className="mb-3 text-sm text-muted">Pick what comes closest for {name}.{!past && <> We&apos;ll resize the rest of today.</>}</p>
          {ESTIMATES.map((e) => (
            <button key={e.id} type="button" className={row} onClick={() => done({ orderId: e.id })}>
              <span className="min-w-0">
                <span className="block font-semibold">{e.order}</span>
                <span className="block text-[13px] text-muted">{e.tip}</span>
              </span>
              <span className="shrink-0 text-[13px] tabular-nums text-muted">about {e.calories} kcal</span>
            </button>
          ))}
          <button type="button" className={row} onClick={() => setView("orders")}>
            <span className="flex items-center gap-3 font-semibold"><Store size={20} className="text-link" aria-hidden /> Fast food</span>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </button>
          {recipes.length > 0 && (
            <button type="button" className={row} onClick={() => setView("recipes")}>
              <span className="flex items-center gap-3 font-semibold"><CookingPot size={20} className="text-link" aria-hidden /> One of my recipes</span>
              <ChevronRight size={18} className="text-muted" aria-hidden />
            </button>
          )}
        </div>
      )}
      {view === "orders" && (
        <OrderFinder diet={state.profile.dietPreference} foodDislikes={state.foodDislikes} slot={slot} room={roomFor(state, date, slot)} action="I ate this" onPick={(order) => done({ orderId: order.id })} />
      )}
      {view === "recipes" && (
        <ul className="space-y-2">
          {recipes.map((recipe) => (
            <li key={recipe.id}>
              <button type="button" className={row} onClick={() => done({ mealId: recipe.id })}>
                <span className="min-w-0 truncate font-semibold">{recipe.title}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-muted">{Math.round(recipe.calories * recipe.portionMultiplier)} kcal</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {view !== "start" && <Button variant="neutral" size="md" className="mt-3 w-full" onClick={() => setView("start")}>Back</Button>}
    </Sheet>
  );
}

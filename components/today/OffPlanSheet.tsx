"use client";

import { ChevronRight, CookingPot, Store } from "lucide-react";
import { useState, type MouseEvent } from "react";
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
export function OffPlanSheet({ state, date, slot, onClose, onAte }: { state: ReadyState; date: string; slot: MealSlot; onClose: () => void; /** After a pick, before the sheet closes. */ onAte?: () => void }) {
  const app = useApp();
  const toast = useToast();
  const [view, setView] = useState<"start" | "orders" | "recipes">("start");
  const name = SLOT_LABEL[slot].toLowerCase();
  const past = date < app.today;
  const recipes = state.customRecipes ?? [];

  /** The pressed row or Back goes with the view it was in: go on at the sheet's title, which says the new one. */
  function show(next: typeof view, event: MouseEvent<HTMLButtonElement>) {
    const title = event.currentTarget.closest("dialog")?.querySelector<HTMLElement>("[data-dialog-title]");
    setView(next);
    window.requestAnimationFrame(() => title?.focus({ preventScroll: true }));
  }

  function done(what: { orderId: string } | { mealId: string }) {
    app.ateSomethingElse(date, slot, what);
    onAte?.();
    onClose();
    // No Undo here: Undo is on the meal's row and under the meals for as long as the choice stays, and a toast with a button is taller and slower to leave.
    toast(past ? `Got it. ${weekdayOf(date)} is updated.` : "Got it. The rest of today is adjusted to fit.");
  }

  const row = "btn-sheen flex min-h-[60px] w-full items-center justify-between gap-3 rounded-inner border border-line px-4 py-2 text-left transition-transform duration-press active:scale-[0.978]";
  return (
    <Sheet
      title={view === "orders" ? "What did you order?" : view === "recipes" ? "Which recipe?" : "I ate something else"}
      onClose={onClose}
      // The lists are long: the way back stays in view under them.
      footer={view !== "start" ? <Button variant="neutral" size="md" className="w-full" onClick={(e) => show("start", e)}>Back</Button> : undefined}
    >
      {view === "start" && (
        <div className="space-y-2 max-[359px]:space-y-1">
          <p className="mb-3 text-balance text-sm text-muted max-[359px]:mb-2">Pick what comes closest for {name}.{!past && <> We&apos;ll resize the rest of today.</>}</p>
          {ESTIMATES.map((e) => (
            <button key={e.id} type="button" className={`${row} max-[359px]:flex-col max-[359px]:items-start max-[359px]:justify-center max-[359px]:gap-0`} onClick={() => done({ orderId: e.id })}>
              <span className="min-w-0">
                <span className="block font-semibold">{e.order}</span>
                <span className="block text-balance text-caption text-muted">{e.tip}</span>
              </span>
              <span className="shrink-0 text-caption tabular-nums text-muted">about {e.calories} kcal</span>
            </button>
          ))}
          <button type="button" className={row} onClick={(e) => show("orders", e)}>
            <span className="flex items-center gap-3 font-semibold"><Store size={20} strokeWidth={1.75} className="text-link" aria-hidden /> Fast food</span>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </button>
          {recipes.length > 0 && (
            <button type="button" className={row} onClick={(e) => show("recipes", e)}>
              <span className="flex items-center gap-3 font-semibold"><CookingPot size={20} strokeWidth={1.75} className="text-link" aria-hidden /> One of my recipes</span>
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
                <span className="shrink-0 text-caption tabular-nums text-muted">{Math.round(recipe.calories * recipe.portionMultiplier)} kcal</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

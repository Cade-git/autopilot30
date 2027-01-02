"use client";

import { Check, ChevronRight, X } from "lucide-react";
import { Dish } from "@/components/meals/Dish";
import { getFastFood } from "@/lib/data/fastFood";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import type { MealSlot } from "@/lib/types";
import { OrderIcon } from "./OrderIcon";
import type { DinnerLine } from "./todayLayout";

/** One 44px line under the date, on a phone under 740px tall only. */
const LINE = "hidden h-11 w-full items-center gap-2.5 rounded-full border text-left mt-1 min-[360px]:mt-2 lg:!hidden [@media(max-height:739px)]:flex";

/**
 * Right after "I ate something else" on a short phone, the same line says so and offers Undo: the row that carries
 * Undo is below the first screen there. It takes the dinner line's place and height, so nothing under it moves.
 */
export function UndoLine({ slot, onUndo }: { slot: MealSlot; onUndo: () => void }) {
  const name = SLOT_LABEL[slot].toLowerCase();
  return (
    <p data-undo-line="" className={`${LINE} border-line bg-surface pl-4`}>
      <span className="min-w-0 flex-1 text-balance text-caption leading-[17px] min-[360px]:text-sm min-[360px]:leading-[18px]">You ate something else for {name}.</span>
      <button type="button" onClick={onUndo} aria-label={`Undo: put your planned ${name} back`} className="min-h-11 shrink-0 rounded-full px-4 text-body-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]">Undo</button>
    </p>
  );
}

/**
 * Tonight's dinner in one line, for a short phone where the dinner row is below the first screen.
 * A taller phone and a desktop show the row itself, so this stays hidden there.
 *
 * The line is one height whatever the name and whatever the time of day: a long name goes onto a second, smaller
 * line inside the same 44px instead of being cut, and the line stays when dinner is on the card or eaten, so the
 * card under it (and Mark Eaten) never moves.
 */
export function DinnerPreview({ planned, state, onOpen, onBack }: DinnerLine & { onOpen: () => void; /** Back to the meal that is next. Left out when dinner is that meal. */ onBack?: () => void }) {
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const meal = getMeal(planned.mealId);
  const shown = state === "shown";
  const frame = `${LINE} py-1 pl-1.5 pr-2.5 ${shown ? "border-action/30 bg-pale" : "border-line bg-surface"}`;
  const body = (
    <>
      {order ? (
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-inset text-muted" aria-hidden><OrderIcon orderId={planned.fastFoodOrderId} size={16} /></span>
      ) : (
        <Dish meal={meal} decorative className="size-8 !rounded-full" />
      )}
      <span className="line-clamp-2 min-w-0 flex-1 text-caption leading-[17px] min-[360px]:text-sm min-[360px]:leading-[18px]">
        <span className={shown ? "text-link" : "text-muted"}>{SLOT_LABEL[planned.slot]} · </span>
        <span className={`font-semibold ${state === "eaten" ? "text-muted" : ""}`}>{order ? order.chain : meal.name}</span>
        {state === "eaten" && <span className="sr-only"> eaten</span>}
      </span>
      {state === "eaten" ? (
        <Check size={16} strokeWidth={2.75} className="shrink-0 text-link" aria-hidden />
      ) : shown ? (
        onBack && <X size={16} strokeWidth={1.75} className="shrink-0 text-link" aria-hidden />
      ) : (
        <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-muted" aria-hidden />
      )}
    </>
  );
  // Dinner is the next meal anyway: the line marks it, and there is nothing to go back to.
  if (shown && !onBack) return <p data-dinner-preview={state} className={frame}>{body}</p>;
  return (
    <button
      type="button"
      onClick={shown ? onBack : onOpen}
      aria-pressed={shown}
      data-dinner-preview={state}
      className={`${frame} transition-transform duration-press active:scale-[0.978]`}
    >
      {body}
    </button>
  );
}

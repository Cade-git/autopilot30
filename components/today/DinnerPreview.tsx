"use client";

import { Check, ChevronRight, Store, X } from "lucide-react";
import { Dish } from "@/components/meals/Dish";
import { getFastFood } from "@/lib/data/fastFood";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import type { DinnerLine } from "./todayLayout";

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
  const frame = `mt-1 hidden h-11 w-full items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-2.5 text-left min-[360px]:mt-2 lg:!hidden [@media(max-height:739px)]:flex ${shown ? "border-action/30 bg-pale" : "border-line bg-surface"}`;
  const body = (
    <>
      {order ? (
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-inset text-muted" aria-hidden><Store size={16} strokeWidth={1.75} /></span>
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

"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { checkPop, checkSpring } from "@/components/ui/springs";
import { useToast } from "@/components/ui/Toast";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { voteOf, type Vote } from "@/lib/logic/taste";
import { useApp } from "@/lib/store";

/** One tap says whether to plan a meal, and meals like it, more or less often. `words`: with the labels, in a recipe. */
export function TasteButtons({ mealId, name, words = false, onSwap }: { mealId: string; name: string; words?: boolean; onSwap?: () => void }) {
  const { state, voteMeal } = useApp();
  const toast = useToast();
  const reduce = useReducedMotion();
  // Their own recipes come from the recipe settings, not from the library this learns about.
  if (!state?.profile || isCustomRecipeId(mealId)) return null;
  const now = voteOf(state.taste, mealId);

  function tap(value: Vote) {
    const next = now === value ? 0 : value;
    const soon = voteMeal(mealId, next);
    if (!next) return;
    const when = soon ? "from next week" : "in your next plan";
    toast(next === 1 ? `More like this ${when}.` : `Less like this ${when}.`, next === -1 && onSwap ? { actionLabel: "Swap this one", onAction: onSwap } : { actionLabel: "Undo", onAction: () => voteMeal(mealId, now) });
  }

  return (
    <div role="group" aria-label={`Your taste: ${name}`} className={words ? "grid grid-cols-2 gap-2" : "-mr-2 flex shrink-0"}>
      {([[-1, ThumbsDown, "Less like this"], [1, ThumbsUp, "More like this"]] as const).map(([value, Icon, label]) => {
        const on = now === value;
        return (
          <motion.button
            key={value}
            type="button"
            aria-pressed={on}
            aria-label={words ? undefined : `${label}: ${name}`}
            onClick={() => tap(value)}
            whileTap={reduce ? undefined : { scale: words ? 0.97 : 0.9 }}
            className={words
              ? `flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-full border px-2 text-sm font-semibold ${on ? "border-action bg-pale text-link" : "border-line bg-surface text-ink"}`
              : `grid size-11 place-items-center rounded-full ${on ? "text-action" : "text-muted"}`}
          >
            <motion.span key={on ? "on" : "off"} initial={reduce ? false : { scale: 0.86 }} animate={reduce ? { scale: 1 } : on ? checkPop : { scale: 1 }} transition={checkSpring}>
              <Icon size={words ? 16 : 20} strokeWidth={2} className={on ? "fill-current" : ""} aria-hidden />
            </motion.span>
            {words && label}
          </motion.button>
        );
      })}
    </div>
  );
}

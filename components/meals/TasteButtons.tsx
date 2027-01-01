"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { checkPop, checkSpring } from "@/components/ui/springs";
import { useToast } from "@/components/ui/Toast";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { voteOf, type Vote } from "@/lib/logic/taste";
import { useApp } from "@/lib/store";

/**
 * One tap says whether to plan a meal, and meals like it, more or less often. `words`: with the labels, in a recipe.
 * `inSheet`: a notice would be hidden behind the open sheet, so the answer is under the buttons instead.
 */
export function TasteButtons({ mealId, name, words = false, inSheet = false, onSwap }: { mealId: string; name: string; words?: boolean; inSheet?: boolean; onSwap?: () => void }) {
  const { state, voteMeal } = useApp();
  const toast = useToast();
  const reduce = useReducedMotion();
  const [said, setSaid] = useState<{ text: string; undo: () => void } | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  // The thumbs are the last thing in a sheet, so what appears under them starts out behind its main button.
  useEffect(() => {
    if (said) answer.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [said, reduce]);
  // Their own recipes come from the recipe settings, not from the library this learns about.
  if (!state?.profile || isCustomRecipeId(mealId)) return null;
  const now = voteOf(state.taste, mealId);

  function tap(value: Vote, thumbTop: number) {
    const next = now === value ? 0 : value;
    const soon = voteMeal(mealId, next);
    if (!next) return setSaid(null);
    // Mark Eaten and Swap Meal are right by the thumbs, so this goes to the top, and not for long.
    // Only when the thumbs themselves are up there does it show at the bottom.
    const when = soon ? "from next week" : "in your next plan";
    const text = next === 1 ? `More like this ${when}.` : `Less like this ${when}.`;
    if (inSheet) return setSaid({ text, undo: () => { voteMeal(mealId, now); setSaid(null); } });
    toast(text, next === -1 && onSwap ? { actionLabel: "Swap this one", onAction: onSwap } : { actionLabel: "Undo", onAction: () => voteMeal(mealId, now) }, { top: thumbTop > 90, durationMs: 3500 });
  }

  const buttons = (
    <div role="group" aria-label={`Your taste: ${name}`} className={words ? "grid grid-cols-2 gap-2" : "flex shrink-0"}>
      {([[-1, ThumbsDown, "Less like this"], [1, ThumbsUp, "More like this"]] as const).map(([value, Icon, label]) => {
        const on = now === value;
        return (
          <motion.button
            key={value}
            type="button"
            aria-pressed={on}
            aria-label={words ? undefined : `${label}: ${name}`}
            onClick={(e) => tap(value, e.currentTarget.getBoundingClientRect().top)}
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
  if (!inSheet) return buttons;
  return (
    <>
      {buttons}
      <div ref={answer} role="status" className="scroll-mb-32">
        {said && (
          <p className="mt-2 flex items-center justify-center gap-2 text-sm font-medium text-ink">
            {said.text}
            <button type="button" onClick={said.undo} className="min-h-11 min-w-11 px-2 font-semibold text-action">Undo</button>
          </p>
        )}
      </div>
    </>
  );
}

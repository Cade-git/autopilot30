"use client";

import { Heart } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import type { MouseEvent } from "react";
import { checkPop, checkSpring } from "@/components/ui/springs";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { isFavoriteMeal } from "@/lib/logic/favorites";
import { useApp } from "@/lib/store";

/** 1-tap heart. Stops the click so a parent card never checks a meal or opens a recipe. */
export function FavoriteMealButton({ mealId, name }: { mealId: string; name: string }) {
  const { state, toggleFavoriteMeal, toggleRecipePin } = useApp();
  // A heart on the person's own recipe keeps it on the plan every week.
  const own = isCustomRecipeId(mealId);
  const favorite = own ? !!state?.customRecipes?.find((r) => r.id === mealId)?.pinned : isFavoriteMeal(state?.favoriteMealIds, mealId);
  const reduce = useReducedMotion();

  function onClick(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.preventDefault();
    if (own) toggleRecipePin(mealId);
    else toggleFavoriteMeal(mealId);
  }

  return (
    <motion.button
      type="button"
      // The label says what a tap will do, so it carries the state by itself.
      aria-label={favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.9 }}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${
        favorite ? "text-[#ff2d55]" : "text-muted"
      }`}
    >
      <motion.span
        key={favorite ? "on" : "off"}
        initial={reduce ? false : { scale: 0.86 }}
        animate={reduce ? { scale: 1 } : favorite ? checkPop : { scale: 1 }}
        transition={checkSpring}
      >
        <Heart size={22} strokeWidth={2.25} className={favorite ? "fill-current" : ""} aria-hidden />
      </motion.span>
    </motion.button>
  );
}

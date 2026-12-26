"use client";

import { Heart } from "lucide-react";
import type { MouseEvent } from "react";
import { isFavoriteMeal } from "@/lib/logic/favorites";
import { useApp } from "@/lib/store";

/** 1-tap heart. Stops the click so a parent card never checks a meal or opens a recipe. */
export function FavoriteMealButton({ mealId, name }: { mealId: string; name: string }) {
  const { state, toggleFavoriteMeal } = useApp();
  const favorite = isFavoriteMeal(state?.favoriteMealIds, mealId);

  function onClick(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.preventDefault();
    toggleFavoriteMeal(mealId);
  }

  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-label={favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      onClick={onClick}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${
        favorite ? "text-[#ff2d55]" : "text-muted"
      }`}
    >
      <Heart size={22} strokeWidth={2.25} className={favorite ? "fill-current" : ""} aria-hidden />
    </button>
  );
}

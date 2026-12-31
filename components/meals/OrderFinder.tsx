"use client";

import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { rankEatingOutOrders, searchOrders, type EatingOutBudget, type RankedEatingOutOrder } from "@/lib/eatingOut";
import type { DietPreference, FastFoodOrder, MealSlot } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { FAST_FOOD_NOTE, FastFoodCard, NO_ORDERS } from "./FastFoodCard";

const PAGE = 8;

interface Props {
  diet: DietPreference;
  foodDislikes?: readonly string[];
  slot: MealSlot;
  /** What the meal has room for. */
  room: EatingOutBudget;
  action: string;
  onPick: (order: FastFoodOrder) => void;
  secondaryAction?: string;
  onSecondary?: (order: FastFoodOrder) => void;
  className?: string;
}

/** Orders only sold in the morning come first at breakfast and last at any other meal, among those that fit the same. */
export function forMealTime(rows: readonly RankedEatingOutOrder[], slot: MealSlot): RankedEatingOutOrder[] {
  const suits = ({ order }: RankedEatingOutOrder) => Number((slot === "breakfast") === !!order.breakfastOnly);
  return [...rows].sort((a, b) => Number(b.fitsBudget) - Number(a.fitsBudget) || suits(b) - suits(a));
}

/** The orders worth knowing, the best ones for the calories that are left first. */
export function OrderFinder({ diet, foodDislikes, slot, room, action, onPick, secondaryAction, onSecondary, className = "space-y-3" }: Props) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const { remainingCalories, remainingProteinG } = room;
  const ranked = useMemo(
    () => forMealTime(rankEatingOutOrders(diet, foodDislikes, { remainingCalories, remainingProteinG }), slot),
    [diet, foodDislikes, remainingCalories, remainingProteinG, slot],
  );
  if (!ranked.length) return <p className="py-6 text-center text-muted">{NO_ORDERS}</p>;
  const found = searchOrders(ranked, query);

  return (
    <div className="space-y-3">
      {/* The same field as Food Search: the app's own clear button at full size, and the shared focus ring on the field. */}
      <div className="relative lg:max-w-md">
        <span className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-muted" aria-hidden><Search size={18} strokeWidth={1.75} /></span>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
          placeholder="Search a restaurant"
          aria-label="Search a restaurant"
          autoComplete="off"
          // In a sheet the field is the first thing under the title, where a ring drawn outside it would be cut off, so there it is drawn inside the edge.
          className="min-h-12 w-full rounded-full border border-line bg-surface py-3 pl-11 pr-12 text-base text-ink placeholder:text-muted [dialog_&]:focus-visible:outline-offset-[-3px]"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => { setQuery(""); setShown(PAGE); }}
            className="absolute right-1 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </div>
      {found.length === 0 && (
        <p role="status" className="py-4 text-center text-sm text-muted">We don&apos;t have that place yet. Look for grilled meat, double protein, and sauce on the side.</p>
      )}
      <div className={className}>
        {found.slice(0, shown).map(({ order, fitsBudget }) => (
          <FastFoodCard
            key={order.id}
            order={order}
            badge={fitsBudget ? "Fits today" : `${order.calories - remainingCalories} kcal over`}
            fits={fitsBudget}
            action={action}
            onAction={() => onPick(order)}
            secondaryAction={secondaryAction}
            onSecondary={onSecondary && (() => onSecondary(order))}
          />
        ))}
      </div>
      {found.length > shown && <Button variant="neutral" size="md" className="w-full" onClick={() => setShown(shown + 12)}>Show more orders</Button>}
      <p className="text-xs text-muted">{FAST_FOOD_NOTE}</p>
    </div>
  );
}

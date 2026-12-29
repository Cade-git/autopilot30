"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { rankEatingOutOrders, searchOrders, type EatingOutBudget } from "@/lib/eatingOut";
import type { DietPreference, FastFoodOrder } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { FAST_FOOD_NOTE, FastFoodCard, NO_ORDERS } from "./FastFoodCard";

const PAGE = 8;

interface Props {
  diet: DietPreference;
  foodDislikes?: readonly string[];
  /** What the meal has room for. */
  room: EatingOutBudget;
  action: string;
  onPick: (order: FastFoodOrder) => void;
  secondaryAction?: string;
  onSecondary?: (order: FastFoodOrder) => void;
  className?: string;
}

/** The orders worth knowing, the best ones for the calories that are left first. */
export function OrderFinder({ diet, foodDislikes, room, action, onPick, secondaryAction, onSecondary, className = "space-y-3" }: Props) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const { remainingCalories, remainingProteinG } = room;
  const ranked = useMemo(
    () => rankEatingOutOrders(diet, foodDislikes, { remainingCalories, remainingProteinG }),
    [diet, foodDislikes, remainingCalories, remainingProteinG],
  );
  if (!ranked.length) return <p className="py-6 text-center text-muted">{NO_ORDERS}</p>;
  const found = searchOrders(ranked, query);

  return (
    <div className="space-y-3">
      <label className="flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 text-muted focus-within:border-accent">
        <Search size={18} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }}
          placeholder="Search a restaurant"
          aria-label="Search a restaurant"
          autoComplete="off"
          className="min-h-11 w-full min-w-0 bg-transparent text-[16px] text-ink outline-none"
        />
      </label>
      {found.length === 0 && (
        <p role="status" className="py-4 text-center text-sm text-muted">We don&apos;t have that place yet. Look for grilled meat, double protein, and sauce on the side.</p>
      )}
      <div className={className}>
        {found.slice(0, shown).map(({ order, fitsBudget }) => (
          <FastFoodCard
            key={order.id}
            order={order}
            badge={fitsBudget ? "Fits today" : `${order.calories - remainingCalories} kcal over`}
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

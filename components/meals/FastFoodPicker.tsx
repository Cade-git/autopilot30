import { Sheet } from "@/components/ui/Sheet";
import { RESTAURANT_NOTE } from "@/lib/logic/allergens";
import { rankEatingOutOrders, remainingDayBudget } from "@/lib/eatingOut";
import type { DietPreference } from "@/lib/types";
import { FAST_FOOD_NOTE, FastFoodCard, NO_VEGETARIAN_ORDERS } from "./FastFoodCard";

interface Props {
  diet: DietPreference;
  foodDislikes?: readonly string[];
  /** We can't check restaurant food for allergens, so nothing is suggested. */
  allergic?: boolean;
  remainingCalories?: number;
  remainingProteinG?: number;
  onPick: (orderId: string) => void;
  onClose: () => void;
}

export function FastFoodPicker({
  diet,
  foodDislikes = [],
  allergic = false,
  remainingCalories = 2000,
  remainingProteinG = 0,
  onPick,
  onClose,
}: Props) {
  const ranked = allergic ? [] : rankEatingOutOrders(diet, foodDislikes, remainingDayBudget(remainingCalories, remainingProteinG, 0, 0));
  return (
    <Sheet title="Eating out? Order one of these." onClose={onClose}>
      {ranked.length ? (
        <div className="space-y-3">
          {ranked.map(({ order, fitsBudget }) => (
            <FastFoodCard
              key={order.id}
              order={order}
              badge={fitsBudget ? "Fits remaining calories" : undefined}
              action="Log to Today"
              onAction={() => onPick(order.id)}
            />
          ))}
          <p className="text-xs text-muted">{FAST_FOOD_NOTE}</p>
        </div>
      ) : (
        <p className="py-6 text-center text-muted">{allergic ? RESTAURANT_NOTE : NO_VEGETARIAN_ORDERS}</p>
      )}
    </Sheet>
  );
}

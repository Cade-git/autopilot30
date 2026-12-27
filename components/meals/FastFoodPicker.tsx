import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { rankEatingOutOrders, remainingDayBudget } from "@/lib/eatingOut";
import type { DietPreference } from "@/lib/types";
import { FAST_FOOD_NOTE, FastFoodCard, NO_VEGETARIAN_ORDERS } from "./FastFoodCard";

interface Props {
  diet: DietPreference;
  foodDislikes?: readonly string[];
  remainingCalories?: number;
  remainingProteinG?: number;
  onPick: (orderId: string) => void;
  /** Something that isn't on the list. */
  onOther: () => void;
  onClose: () => void;
}

export function FastFoodPicker({
  diet,
  foodDislikes = [],
  remainingCalories = 2000,
  remainingProteinG = 0,
  onPick,
  onOther,
  onClose,
}: Props) {
  const ranked = rankEatingOutOrders(diet, foodDislikes, remainingDayBudget(remainingCalories, remainingProteinG, 0, 0));
  return (
    <Sheet title="Eating out? Order one of these." onClose={onClose}>
      <Button variant="neutral" size="md" className="mb-3 w-full" onClick={onOther}>Ate something else?</Button>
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
        <p className="py-6 text-center text-muted">{NO_VEGETARIAN_ORDERS}</p>
      )}
    </Sheet>
  );
}

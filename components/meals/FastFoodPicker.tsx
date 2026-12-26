import { Sheet } from "@/components/ui/Sheet";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { fastFoodAllowed } from "@/lib/plan";
import type { DietPreference } from "@/lib/types";
import { FAST_FOOD_NOTE, FastFoodCard, NO_VEGETARIAN_ORDERS } from "./FastFoodCard";

interface Props {
  diet: DietPreference;
  onPick: (orderId: string) => void;
  onClose: () => void;
}

export function FastFoodPicker({ diet, onPick, onClose }: Props) {
  const orders = FAST_FOOD.filter((f) => fastFoodAllowed(f, diet));
  return (
    <Sheet title="Stuck out? Order one of these." onClose={onClose}>
      {orders.length ? (
        <div className="space-y-3">
          {orders.map((o) => <FastFoodCard key={o.id} order={o} action="Use this order" onAction={() => onPick(o.id)} />)}
          <p className="text-xs text-muted">{FAST_FOOD_NOTE}</p>
        </div>
      ) : (
        <p className="py-6 text-center text-muted">{NO_VEGETARIAN_ORDERS}</p>
      )}
    </Sheet>
  );
}

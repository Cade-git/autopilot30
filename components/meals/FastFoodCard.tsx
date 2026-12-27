import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { FastFoodOrder } from "@/lib/types";

export const FAST_FOOD_NOTE = "Nutrition is approximate and may vary by location and customization.";
export const NO_VEGETARIAN_ORDERS = "Vegetarian bailout orders are coming soon — try a meal swap instead.";

export function FastFoodCard({ order, action, onAction }: { order: FastFoodOrder; action: string; onAction: () => void }) {
  return (
    <Card className="flex flex-col">
      <p className="card-title">{order.chain}</p>
      <p className="mt-1 text-[15px] leading-snug">{order.order}</p>
      <p className="mt-2 text-sm tabular-nums text-muted">approx. {order.calories} kcal · {order.proteinG} g protein</p>
      {order.tip && <p className="mb-3 mt-2 text-sm text-action">Tip: {order.tip}</p>}
      <Button variant="outline" size="md" className="mt-auto w-full" onClick={onAction}>{action}</Button>
    </Card>
  );
}

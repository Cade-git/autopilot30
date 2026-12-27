import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { FastFoodOrder } from "@/lib/types";

export const FAST_FOOD_NOTE = "Nutrition is approximate and may vary by location and customization.";
export const NO_VEGETARIAN_ORDERS = "Vegetarian bailout orders are coming soon — try a meal swap instead.";

export function FastFoodCard({
  order,
  action,
  onAction,
  secondaryAction,
  onSecondary,
  badge,
}: {
  order: FastFoodOrder;
  action: string;
  onAction: () => void;
  secondaryAction?: string;
  onSecondary?: () => void;
  badge?: string;
}) {
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2">
        <p className="card-title">{order.chain}</p>
        {badge && <span className="rounded-full bg-pale px-2 py-0.5 text-[11px] font-semibold text-action">{badge}</span>}
      </div>
      <p className="mt-1 text-[15px] leading-snug">{order.order}</p>
      <p className="mt-2 text-sm tabular-nums text-muted">approx. {order.calories} kcal · {order.proteinG} g protein</p>
      {order.tip && <p className="mb-3 mt-2 text-sm text-action">Tip: {order.tip}</p>}
      <div className="mt-auto space-y-2">
        <Button variant="outline" size="md" className="w-full" onClick={onAction}>{action}</Button>
        {secondaryAction && onSecondary && (
          <Button variant="neutral" size="md" className="w-full" onClick={onSecondary}>{secondaryAction}</Button>
        )}
      </div>
    </Card>
  );
}

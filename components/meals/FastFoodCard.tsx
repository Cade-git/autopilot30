import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { proteinPer100 } from "@/lib/eatingOut";
import type { FastFoodOrder } from "@/lib/types";
import { TEXT_BUTTON, TINT_BUTTON } from "./buttonLooks";

export const FAST_FOOD_NOTE = "Nutrition is approximate and may vary by location and customization. The chains aren't affiliated with this app.";
export const NO_ORDERS = "The foods you avoid rule out every order we know. A meal swap is the better bet.";

export function FastFoodCard({
  order,
  action,
  onAction,
  secondaryAction,
  onSecondary,
  badge,
  fits = true,
}: {
  order: FastFoodOrder;
  action: string;
  onAction: () => void;
  secondaryAction?: string;
  onSecondary?: () => void;
  badge?: string;
  /** The badge says the order fits. One that does not is told in plain grey: it is information, not a warning. */
  fits?: boolean;
}) {
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2">
        <p className="card-title">{order.chain}</p>
        {badge && <span className="shrink-0 pt-0.5 tabular-nums"><Pill tone={fits ? "brand" : "slate"}>{badge}</Pill></span>}
      </div>
      <p className="mt-1 text-body-sm">{order.order}</p>
      {order.tip && (
        <p className="mt-2 rounded-control bg-inset px-3 py-2 text-sm">
          <span className="font-semibold">Order it like this: </span>{order.tip}
        </p>
      )}
      <p className="mb-3 mt-2 text-sm tabular-nums text-muted">
        approx. {order.calories} kcal · {order.proteinG} g protein ·{" "}
        <span className="whitespace-nowrap">{proteinPer100(order)} g per 100 kcal</span>
        {order.breakfastOnly && <>{" · "}<span className="whitespace-nowrap">breakfast only</span></>}
      </p>
      {/* One button to press and one quieter choice, so a list of orders does not read as a table of equal buttons. */}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1">
        <button type="button" className={`${TINT_BUTTON} grow`} onClick={onAction}>{action}</button>
        {secondaryAction && onSecondary && (
          <button type="button" className={`${TEXT_BUTTON} grow`} onClick={onSecondary}>{secondaryAction}</button>
        )}
      </div>
    </Card>
  );
}

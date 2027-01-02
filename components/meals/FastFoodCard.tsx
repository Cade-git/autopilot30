import { useId } from "react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { proteinPer100 } from "@/lib/eatingOut";
import type { FastFoodOrder } from "@/lib/types";
import { TEXT_BUTTON, TINT_BUTTON } from "./buttonLooks";
import { DotLine } from "./DotLine";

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
  const id = useId();
  // Read after the words on a button, so a list of orders is not a list of the same two buttons.
  const which = `${id}-chain ${id}-order`;
  return (
    <Card className="flex h-full flex-col [container-type:inline-size]">
      <div className="flex items-start justify-between gap-2">
        <p id={`${id}-chain`} className="card-title">{order.chain}</p>
        {badge && <span className="shrink-0 pt-0.5 tabular-nums"><Pill tone={fits ? "brand" : "slate"}>{badge}</Pill></span>}
      </div>
      <p id={`${id}-order`} className="mt-1 text-body-sm">{order.order}</p>
      {order.tip && (
        <p className="mt-2 rounded-control bg-inset px-3 py-2 text-sm">
          <span className="font-semibold">Order it like this: </span>{order.tip}
        </p>
      )}
      {/* Each figure stays whole and each dot travels with the figure it introduces, so a line never ends on one. */}
      <p className="mb-3 mt-auto pt-2 text-sm tabular-nums text-muted">
        <DotLine pairs items={[`approx. ${order.calories} kcal`, `${order.proteinG} g protein`, `${proteinPer100(order)} g per 100 kcal`, ...(order.breakfastOnly ? ["breakfast only"] : [])]} />
      </p>
      {/*
        One button to press and one quieter choice, so a list of orders does not read as a table of equal buttons.
        The card's own width decides the layout, never the length of the words: one under the other on a narrow card,
        side by side once the card has 360px inside it, as on a large phone. Every card on a screen is drawn the same way.
      */}
      <div className="flex flex-col gap-1 [@container(min-width:360px)]:flex-row [@container(min-width:360px)]:items-center [@container(min-width:360px)]:gap-2">
        <button type="button" id={`${id}-first`} aria-labelledby={`${id}-first ${which}`} className={`${TINT_BUTTON} [@container(min-width:360px)]:grow`} onClick={onAction}>{action}</button>
        {secondaryAction && onSecondary && (
          <button type="button" id={`${id}-second`} aria-labelledby={`${id}-second ${which}`} className={`${TEXT_BUTTON} -mb-2 [@container(min-width:360px)]:mb-0 [@container(min-width:360px)]:grow`} onClick={onSecondary}>{secondaryAction}</button>
        )}
      </div>
    </Card>
  );
}

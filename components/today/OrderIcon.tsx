import { Store, Utensils } from "lucide-react";
import { isEstimateId } from "@/lib/offPlan";

/** A shop for a fast-food order. A meal they only gave a size for may have been eaten at home, so it gets a plain fork and knife. */
export function OrderIcon({ orderId, size }: { orderId: string | undefined; size: number }) {
  const Icon = isEstimateId(orderId) ? Utensils : Store;
  return <Icon size={size} strokeWidth={1.75} aria-hidden />;
}

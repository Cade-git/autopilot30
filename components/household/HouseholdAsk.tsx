"use client";

import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";
import { SizePicker } from "./SizePicker";

/** Asked once on Today, of people whose quiz didn't have the question yet. */
export function HouseholdAsk() {
  const app = useApp();
  const toast = useToast();
  const router = useRouter();
  return (
    <section aria-label="Who you cook dinner for" className="surface-card animate-fade space-y-3 rounded-card p-4">
      <div>
        <p className="font-semibold leading-snug">How many people do you cook dinner for?</p>
        <p className="mt-1 text-sm text-muted">Dinners and your grocery list are then sized for everyone.</p>
      </div>
      <SizePicker value={0} id="household-ask" onChange={(size) => {
        app.setHouseholdSize(size);
        if (size > 1) toast(`Dinners and groceries are for ${size} now.`, { actionLabel: "Add names", onAction: () => router.push("/household") });
      }} />
    </section>
  );
}

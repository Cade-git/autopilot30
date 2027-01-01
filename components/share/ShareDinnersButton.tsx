"use client";

import { Share } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { isFilming } from "@/lib/demo";
import { filmingSessionActive } from "@/lib/filming";
import { useApp } from "@/lib/store";
import type { DailyPlan } from "@/lib/types";
import { reloadIfOutdated } from "@/lib/update";

type Sheet = typeof import("./WeekDinnersSheet").WeekDinnersSheet;

/** "Share this week's dinners" on the plan reveal. Nothing of the picture is downloaded before the tap. */
export function ShareDinnersButton({ plan, fromDay }: { plan: DailyPlan[]; fromDay: number }) {
  const toast = useToast();
  const { state } = useApp();
  const [Sheet, setSheet] = useState<Sheet | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const hasDinner = plan.some((day) => day.dayNumber >= fromDay && day.dayNumber < fromDay + 7 && day.meals.some((m) => m.slot === "dinner"));
  if (!hasDinner || isFilming(state) || filmingSessionActive()) return null;

  async function show() {
    if (loading) return;
    if (!Sheet) {
      setLoading(true);
      try {
        const { WeekDinnersSheet } = await import("./WeekDinnersSheet");
        setSheet(() => WeekDinnersSheet);
      } catch {
        toast("Sharing needs a connection. Check yours, then try again.");
        void reloadIfOutdated(); // the file may be gone because this page is of an older release
        return;
      } finally {
        setLoading(false);
      }
    }
    setOpen(true);
  }

  return (
    <>
      <Button variant="outline" className="mb-3" aria-busy={loading || undefined} onClick={() => void show()}>
        {/* The same size while it loads, so nothing on the page moves. */}
        <Share size={18} strokeWidth={1.75} aria-hidden /> Share this week&apos;s dinners
      </Button>
      {Sheet && <Sheet open={open} plan={plan} fromDay={fromDay} onClose={() => setOpen(false)} />}
    </>
  );
}

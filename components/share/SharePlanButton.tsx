"use client";

import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { shareOrCopyText, thisDevice } from "@/components/share/shareText";
import { ensureShareRef, planShareText } from "@/lib/sharePlan";

export function SharePlanButton({
  calorieTarget,
  proteinFloorG,
}: {
  calorieTarget: number;
  proteinFloorG: number;
}) {
  const toast = useToast();

  async function share() {
    const text = planShareText({
      calorieTarget,
      proteinFloorG,
      refCode: ensureShareRef(),
    });
    // Where there is no share sheet the line and its link are copied, and the tap says so.
    const result = await shareOrCopyText(text, "My 2027 EasyLean plan", thisDevice());
    if (result === "copied") toast("Copied!");
  }

  return (
    <Button variant="outline" size="md" className="w-full" onClick={() => void share()}>
      <Share2 size={16} aria-hidden />
      Share My 2027 Plan
    </Button>
  );
}

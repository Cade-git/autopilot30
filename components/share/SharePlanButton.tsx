"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ensureShareRef, planShareText, shareOrCopy } from "@/lib/sharePlan";

export function SharePlanButton({
  calorieTarget,
  proteinFloorG,
  compact = false,
}: {
  calorieTarget: number;
  proteinFloorG: number;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const text = planShareText({
      calorieTarget,
      proteinFloorG,
      refCode: ensureShareRef(),
    });
    const result = await shareOrCopy(text, "My 2027 EasyLean plan");
    if (result === "copied") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <Button variant={compact ? "neutral" : "outline"} size="md" className={compact ? "w-full" : "w-full"} onClick={() => void share()}>
      <Share2 size={16} aria-hidden />
      {copied ? "Copied!" : "Share My 2027 Plan"}
    </Button>
  );
}

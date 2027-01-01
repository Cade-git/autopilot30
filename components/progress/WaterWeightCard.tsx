import { Droplets } from "lucide-react";

export function WaterWeightCard() {
  return (
    <div className="surface-card flex gap-3 rounded-card p-4">
      <Droplets size={22} strokeWidth={1.75} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <p className="text-pretty text-body-sm">
        <strong className="font-semibold">Scale jumped a little overnight?</strong> That&apos;s water/sodium, not fat. Trust the 7-day line.
      </p>
    </div>
  );
}

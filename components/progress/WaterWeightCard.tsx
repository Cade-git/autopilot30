import { Droplets } from "lucide-react";

export function WaterWeightCard() {
  return (
    <div className="flex gap-3 rounded-card bg-slate-100 p-4">
      <Droplets size={22} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <p className="text-[15px]">
        <strong className="font-semibold">Scale jumped 1–2 lbs overnight?</strong> That&apos;s water/sodium, not fat — trust the 7-day line.
      </p>
    </div>
  );
}

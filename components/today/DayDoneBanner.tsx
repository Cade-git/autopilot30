import { CircleCheck } from "lucide-react";
import type { DayDone } from "@/lib/dayDone";

export function DayDoneBanner({ done }: { done: DayDone }) {
  if (!done.complete) return <p className="px-1 text-sm text-muted">{done.title}</p>;
  return (
    <section aria-label="Day complete" className="animate-fade rounded-card bg-brand-tint p-4 text-center">
      {/* On the narrowest phones the title takes two lines: the check goes above it, so the two stay together. */}
      <p className="flex items-center justify-center gap-2 text-balance text-lg font-semibold leading-snug text-link max-[359px]:flex-col max-[359px]:gap-1 max-[359px]:text-callout">
        <CircleCheck size={24} strokeWidth={1.75} className="shrink-0" aria-hidden /> {done.title}
      </p>
      {done.next && <p className="mt-1 text-body-sm text-ink">{done.next}</p>}
    </section>
  );
}

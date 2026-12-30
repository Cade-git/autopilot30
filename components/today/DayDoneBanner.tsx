import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import type { DayDone } from "@/lib/dayDone";

export function DayDoneBanner({ done, children }: { done: DayDone; children?: ReactNode }) {
  if (!done.complete) return <p className="px-1 text-sm text-muted">{done.title}</p>;
  return (
    <section aria-label="Day complete" className="animate-fade rounded-card bg-brand-tint p-4 text-center">
      <p className="flex items-center justify-center gap-2 text-lg font-semibold leading-snug text-action">
        <CircleCheck size={24} className="shrink-0" aria-hidden /> {done.title}
      </p>
      {done.next && <p className="mt-1 text-[15px] text-ink">{done.next}</p>}
      {children}
    </section>
  );
}

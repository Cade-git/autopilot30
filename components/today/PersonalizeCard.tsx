import { X } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";

/** Shown once to people whose plan predates the newer questions. */
export function PersonalizeCard({ onClose }: { onClose: () => void }) {
  return (
    <Card className="flex items-start gap-2 rounded-[22px]">
      <div className="min-w-0 flex-1">
        <p className="card-title">Personalize more</p>
        <p className="mt-1 text-sm text-muted">Tell us about allergies, cooking time, budget and your usual steps, and your plan will fit you better.</p>
        <Link href="/settings?open=fit" className="inline-flex min-h-11 items-center font-semibold text-action">Open Settings</Link>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-muted">
        <X size={20} aria-hidden />
      </button>
    </Card>
  );
}

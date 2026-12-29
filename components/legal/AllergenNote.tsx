import { Info } from "lucide-react";

/** Owner-approved allergen reminder. Presentation only. */
export const ALLERGEN_REMINDER =
  "Foods you avoid are preferences, not an allergy check. Check labels and ingredients before you eat.";

export function AllergenNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-[13px] leading-5 text-muted ${className}`.trim()}>
      <Info size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <span>{ALLERGEN_REMINDER}</span>
    </p>
  );
}

import { Info } from "lucide-react";

/** Legal-approved doctor-check note. Presentation only. */
export const DOCTOR_CHECK_NOTE =
  "If you are 65 or older or have a medical condition, check with your doctor before you start a new diet or exercise plan.";

export function DoctorCheckNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-[13px] leading-5 text-muted ${className}`.trim()}>
      <Info size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />
      <span>{DOCTOR_CHECK_NOTE}</span>
    </p>
  );
}

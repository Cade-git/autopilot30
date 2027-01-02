/** Legal-approved wording. Sits directly under every Get Started button and again in the footer. Do not reword. */
export const FINE_PRINT = "For adults 18 and older. General wellness guidance, not medical advice.";

export function FinePrint({ className = "text-muted" }: { className?: string }) {
  return <p className={`text-balance text-[13px] leading-snug ${className}`}>{FINE_PRINT}</p>;
}

interface Props {
  value: number;
  max: number;
  label: string;
  tone?: "brand" | "amber";
  className?: string;
}

export function ProgressBar({ value, max, label, tone = "brand", className = "h-2" }: Props) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`overflow-hidden rounded-full bg-line ${className}`}
    >
      <div
        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${tone === "brand" ? "bg-accent" : "bg-streak"}`}
        style={{ transform: `translate3d(0,0,0) scaleX(${pct / 100})` }}
      />
    </div>
  );
}

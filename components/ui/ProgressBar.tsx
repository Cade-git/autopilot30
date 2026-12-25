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
        className={`h-full rounded-full transition-[width] duration-300 ${tone === "brand" ? "bg-accent" : "bg-streak"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

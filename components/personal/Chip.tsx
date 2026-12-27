import type { ReactNode } from "react";

export function Chip({ on, onClick, children, radio = false }: { on: boolean; onClick: () => void; children: ReactNode; radio?: boolean }) {
  return (
    <button
      type="button"
      {...(radio ? { role: "radio", "aria-checked": on } : { "aria-pressed": on })}
      onClick={onClick}
      className={`min-h-11 min-w-11 rounded-full px-4 text-sm font-semibold ${on ? "bg-pale text-link ring-2 ring-accent" : "btn-sheen border border-line text-ink"}`}
    >
      {children}
    </button>
  );
}

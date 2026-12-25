import { Check } from "lucide-react";

interface Props {
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
}

export function OptionCard({ label, description, selected, onSelect }: Props) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-card border-2 px-4 py-3 text-left transition-colors ${
        selected ? "border-action bg-brand-tint" : "border-line bg-white"
      }`}
    >
      <span>
        <span className="block font-bold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      {selected && <Check size={22} strokeWidth={3} className="shrink-0 animate-pop text-action" aria-hidden />}
    </button>
  );
}

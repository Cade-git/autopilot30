import { Check } from "lucide-react";

export function CheckCircle({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors ${
        done ? "border-action bg-action text-white" : "border-disabled bg-white"
      }`}
    >
      {done && <Check size={16} strokeWidth={3} className="animate-pop" />}
    </span>
  );
}

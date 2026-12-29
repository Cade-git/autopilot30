"use client";

import { Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { checkSpring } from "@/components/ui/springs";

interface Props {
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
  icon?: LucideIcon;
}

export function OptionCard({ label, description, selected, onSelect, icon: Icon }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      className={`press-card flex min-h-[68px] w-full items-center gap-3 rounded-card px-4 py-3 text-left transition-colors ${
        selected ? "border-2 border-accent bg-pale" : "surface-card border-[1.5px] border-line"
      }`}
    >
      {Icon && (
        <span className={`grid size-10 shrink-0 place-items-center rounded-[12px] ${selected ? "bg-surface text-action" : "bg-inset text-muted"}`}>
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-snug">
          {label.includes("microwave-only") ? (
            <>
              {label.slice(0, label.indexOf("microwave-only"))}
              <span className="whitespace-nowrap">microwave-only</span>
            </>
          ) : label}
        </span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-full ${
          selected ? "bg-action text-white" : "border border-line bg-transparent"
        }`}
      >
        {selected && (
          <motion.span
            initial={reduce ? false : { scale: 0.6 }}
            animate={{ scale: 1 }}
            transition={reduce ? { duration: 0.12 } : checkSpring}
          >
            <Check size={14} strokeWidth={2.75} aria-hidden />
          </motion.span>
        )}
      </span>
    </motion.button>
  );
}

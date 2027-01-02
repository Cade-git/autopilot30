"use client";

import { Check, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { moveRadioFocus } from "@/components/ui/SlidingPills";
import { checkPop, checkSpring } from "@/components/ui/springs";

interface Props {
  label: string;
  /** A small picture before the label. Screen readers skip it and read the label alone. */
  icon?: LucideIcon;
  description?: string;
  selected: boolean;
  onSelect: () => void;
}

export function OptionCard({ label, icon: Icon, description, selected, onSelect }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      onKeyDown={moveRadioFocus}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      className={`flex min-h-[60px] w-full items-center gap-3 rounded-card border-2 px-4 py-3 text-left transition-colors duration-fast ${
        selected ? "border-accent bg-pale" : "surface-card border-line"
      }`}
    >
      {Icon && <Icon size={20} strokeWidth={1.75} className="shrink-0 text-action" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="font-bold">{label}</span>
          {/* The mark's place is kept on the label's own line, chosen or not, so choosing never re-wraps the words or moves the list. */}
          <span className="grid size-[22px] shrink-0 place-items-center" aria-hidden>
            {selected && (
              <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
                <Check size={22} strokeWidth={2.75} className="text-action" />
              </motion.span>
            )}
          </span>
        </span>
        {description && <span className="block text-balance text-sm text-muted">{description}</span>}
      </span>
    </motion.button>
  );
}

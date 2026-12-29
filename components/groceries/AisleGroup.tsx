import { Check, ChevronDown } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { softSpring } from "@/components/ui/springs";
import { GroceryRows, type GroceryListProps } from "./GroceryRow";

interface Props extends GroceryListProps {
  label: string;
  collapsible?: boolean;
  /** Opened from the start. */
  startOpen?: boolean;
}

export function AisleGroup({ label, items, onToggle, collapsible, startOpen = false }: Props) {
  const [open, setOpen] = useState(startOpen);
  const reduce = useReducedMotion();
  const expanded = !collapsible || open;
  const complete = items.length === 0;
  const heading = (
    <>
      {label}
      <span className="flex shrink-0 items-center gap-2 text-[13px] font-medium tracking-normal text-muted">
        {complete ? (
          <>
            <Check size={18} strokeWidth={2.75} className="text-action" aria-hidden />
            <span className="sr-only">All checked</span>
          </>
        ) : (
          <>{items.length} {items.length === 1 ? "item" : "items"}</>
        )}
        {collapsible && !complete && (
          <ChevronDown size={18} strokeWidth={1.75} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        )}
      </span>
    </>
  );

  return (
    <motion.section layout={reduce ? false : "position"} transition={softSpring} aria-label={label}>
      <Card className={collapsible ? "!py-2" : "has-[li]:!pb-1"}>
        <h2 className={`font-sans text-[17px] font-semibold leading-[1.3] tracking-[-0.015em] ${collapsible ? "grid min-h-11" : ""}`}>
          {collapsible && !complete ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
            >
              {heading}
            </button>
          ) : (
            <span className="flex items-center justify-between gap-3">{heading}</span>
          )}
        </h2>
        {expanded && <GroceryRows items={items} onToggle={onToggle} />}
      </Card>
    </motion.section>
  );
}

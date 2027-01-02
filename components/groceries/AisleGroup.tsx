import { Check, ChevronDown } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { softSpring } from "@/components/ui/springs";
import { GroceryRows, type GroceryListProps } from "./GroceryRow";

interface Props extends GroceryListProps {
  label: string;
  collapsible?: boolean;
  /** Opened from the start. */
  startOpen?: boolean;
  /** Set by the screen when it needs to open or close the group itself. Left out, the group keeps its own state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function AisleGroup({ label, items, onToggle, note, collapsible, startOpen = false, open: openProp, onOpenChange }: Props) {
  const [ownOpen, setOwnOpen] = useState(startOpen);
  const open = openProp ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const reduce = useReducedMotion();
  const expanded = !collapsible || open;
  const complete = items.length === 0;
  const heading = (
    <>
      {label}
      <span className="flex shrink-0 items-center gap-2 font-sans text-caption font-medium tracking-normal text-muted">
        {complete ? (
          <>
            <Check size={18} strokeWidth={2.75} className="text-action" aria-hidden />
            <span className="sr-only">All checked</span>
          </>
        ) : (
          <>{items.length} {items.length === 1 ? "item" : "items"}</>
        )}
        {collapsible && !complete && (
          <ChevronDown size={18} strokeWidth={1.75} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
        )}
      </span>
    </>
  );

  return (
    <motion.section layout={reduce ? false : "position"} transition={softSpring} aria-label={label} className="scroll-mt-12">
      <Card
        className={`aisle-card ${collapsible ? "!py-2" : "has-[li]:!pb-1"}`}
        // About how tall the title and rows are, for the scrollbar and for going back to the same place, until they are drawn.
        style={{ containIntrinsicSize: `auto ${(collapsible ? 44 : 24) + (expanded ? items.length * 57 : 0)}px` }}
      >
        <h2 className={`card-title ${collapsible ? "grid min-h-11" : ""}`}>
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
        {expanded && <GroceryRows items={items} onToggle={onToggle} note={note} />}
      </Card>
    </motion.section>
  );
}

"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { pillSpring, pressSpring, tap } from "./springs";

export interface PillItem<T extends string> {
  id: T;
  label: ReactNode;
}

interface Props<T extends string> {
  items: PillItem<T>[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  role?: "tablist" | "radiogroup" | "group";
  scroll?: boolean;
  className?: string;
  itemClassName?: string;
}

/** Exclusive pill bar whose ConnecTable glass sled slides with spring physics. */
export function SlidingPills<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  role = "tablist",
  scroll = false,
  className = "",
  itemClassName = "",
}: Props<T>) {
  const reduce = useReducedMotion();
  const itemRole = role === "tablist" ? "tab" : role === "radiogroup" ? "radio" : undefined;

  return (
    <LayoutGroup id={layoutId}>
      <div
        role={role}
        aria-label={ariaLabel}
        className={`glass-nav flex min-w-0 p-[5px] ${scroll ? "w-full max-w-full overflow-x-auto [scrollbar-width:none]" : ""} ${className}`}
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <motion.button
              key={item.id}
              type="button"
              role={itemRole}
              aria-selected={role === "tablist" ? active : undefined}
              aria-checked={role === "radiogroup" ? active : undefined}
              aria-pressed={role === "group" ? active : undefined}
              onClick={() => onChange(item.id)}
              whileTap={reduce ? undefined : tap}
              transition={pressSpring}
              className={`relative flex min-h-11 shrink-0 items-center justify-center rounded-full px-3.5 text-sm font-semibold ${
                scroll ? "" : "flex-1"
              } ${active ? "text-link" : "text-[rgb(var(--tab-ink))]"} ${itemClassName}`}
            >
              {active && (
                <motion.span
                  layoutId={`${layoutId}-sled`}
                  className="nav-sled-pill absolute inset-0"
                  transition={reduce ? { duration: 0.15 } : pillSpring}
                />
              )}
              <span className="relative z-10 whitespace-nowrap">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

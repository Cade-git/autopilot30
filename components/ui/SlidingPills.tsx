"use client";

import { useEffect, type ReactNode } from "react";
import { useSlidingPill } from "./useSlidingPill";

export interface PillItem<T extends string> {
  id: T;
  label: ReactNode;
  disabled?: boolean;
}

interface Props<T extends string> {
  items: PillItem<T>[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  role?: "tablist" | "radiogroup" | "group";
  scroll?: boolean;
  wrap?: boolean;
  className?: string;
  itemClassName?: string;
}

const DEFAULT_ITEM = "px-3.5 text-sm";

/** Exclusive pill bar. The highlight slides with translate3d on a solid track. */
export function SlidingPills<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  role = "tablist",
  scroll = false,
  wrap = false,
  className = "",
  itemClassName = DEFAULT_ITEM,
}: Props<T>) {
  const track = useSlidingPill<HTMLDivElement>("[data-active='true']", `${layoutId}:${value}`);
  const itemRole = role === "tablist" ? "tab" : role === "radiogroup" ? "radio" : undefined;

  useEffect(() => {
    if (!scroll) return;
    const box = track.current;
    const active = box?.querySelector<HTMLElement>("[data-active='true']");
    if (!box || !active) return;
    const left = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2;
    box.scrollTo({ left: Math.max(0, left) });
  }, [scroll, track, value]);

  useEffect(() => {
    if (!scroll) return;
    const box = track.current;
    if (!box) return;
    const sync = () => {
      const atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 2;
      const overflow = box.scrollWidth > box.clientWidth + 2;
      box.dataset.end = !overflow || atEnd ? "true" : "false";
    };
    sync();
    box.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(box);
    return () => {
      box.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [scroll, track, items.length]);

  return (
    <div
      ref={track}
      role={role}
      aria-label={ariaLabel}
      data-no-tab-swipe=""
      className={`pill-track flex min-w-0 p-[5px] ${wrap ? "flex-wrap gap-1" : ""} ${scroll && !wrap ? "scroll-fade w-full max-w-full overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-px-2 pr-4 touch-pan-x touch-pan-y [scrollbar-width:none]" : ""} ${className}`}
    >
      <span className="sled nav-sled-pill" aria-hidden />
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            data-active={active ? "true" : undefined}
            role={itemRole}
            aria-selected={role === "tablist" ? active : undefined}
            aria-checked={role === "radiogroup" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            aria-disabled={item.disabled || undefined}
            disabled={item.disabled}
            onClick={() => { if (!item.disabled) onChange(item.id); }}
            className={`relative z-10 flex min-h-11 shrink-0 items-center justify-center rounded-full font-semibold transition-colors duration-150 ${
              scroll || wrap ? "" : "flex-1"
            } ${active ? "text-link" : item.disabled ? "text-dot" : "text-[rgb(var(--tab-ink))]"} ${item.disabled ? "opacity-45" : ""} ${itemClassName}`}
          >
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

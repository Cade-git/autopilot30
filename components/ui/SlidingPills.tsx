"use client";

import { useEffect, type KeyboardEvent, type ReactNode } from "react";
import { tabAfterKey } from "@/components/meals/mealsView";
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
  className?: string;
  itemClassName?: string;
}

const DEFAULT_ITEM = "px-3.5 text-sm";

/** Arrows, Home and End move between the choices of a radio group. Space or Enter chooses: some choices rebuild the plan at once. */
export function moveRadioFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const group = event.currentTarget.closest("[role='radiogroup']");
  const radios = group ? [...group.querySelectorAll<HTMLElement>("[role='radio']:not([disabled])")] : [];
  const at = radios.indexOf(event.target as HTMLElement);
  if (at < 0) return;
  const key = event.key === "ArrowDown" ? "ArrowRight" : event.key === "ArrowUp" ? "ArrowLeft" : event.key;
  const next = tabAfterKey(key, at, radios.length);
  if (next === null) return;
  event.preventDefault();
  radios[next].focus();
}

/** Exclusive pill bar. The highlight slides with translate3d on a solid track. */
export function SlidingPills<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  role = "tablist",
  scroll = false,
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
    const centre = () => box.scrollTo({ left: Math.max(0, active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2) });
    centre();
    // Turning the phone changes how much of the bar shows: keep the chosen pill in it.
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(centre);
    watch.observe(box);
    return () => watch.disconnect();
  }, [scroll, track, value]);

  return (
    <div
      ref={track}
      role={role}
      aria-label={ariaLabel}
      onKeyDown={role === "radiogroup" ? moveRadioFocus : undefined}
      className={`pill-track flex min-w-0 p-[5px] ${scroll ? "w-full max-w-full overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-px-2 pr-2 touch-pan-x touch-pan-y [scrollbar-width:none]" : ""} ${className}`}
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
            tabIndex={role === "tablist" ? (active ? 0 : -1) : undefined}
            aria-checked={role === "radiogroup" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            aria-disabled={item.disabled || undefined}
            disabled={item.disabled}
            onClick={() => { if (!item.disabled) onChange(item.id); }}
            className={`relative z-10 flex min-h-11 shrink-0 items-center justify-center rounded-full font-semibold transition-colors duration-150 ${
              scroll ? "" : "flex-1"
            } ${active ? "text-link" : item.disabled ? "text-dot" : "text-[rgb(var(--tab-ink))]"} ${item.disabled ? "opacity-45" : ""} ${itemClassName}`}
          >
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

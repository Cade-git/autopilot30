"use client";

import { useSlidingPill } from "@/components/ui/useSlidingPill";

export function MealsModeTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const track = useSlidingPill<HTMLDivElement>("[data-active='true']", `meals-mode-switch:${value}`);

  return (
    <div
      ref={track}
      role="tablist"
      aria-label="Meals views"
      data-no-tab-swipe=""
      className="pill-track relative flex w-full min-w-0 flex-wrap gap-1 p-[5px]"
    >
      <span className="sled nav-sled-pill" aria-hidden />
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-active={active ? "true" : undefined}
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative z-10 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-3 text-[13px] font-semibold ${
              active ? "text-link" : "text-[rgb(var(--tab-ink))]"
            }`}
          >
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

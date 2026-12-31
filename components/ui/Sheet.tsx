"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { movePull, pullCloses, startPull } from "@/lib/ui/sheetDrag";
import type { Pull } from "@/lib/ui/sheetDrag";
import { useModalDialog } from "./useModalDialog";

/** Pulling a sheet down is for phones, where it sits at the bottom, and for people who have not asked for less motion. */
const canPull = () =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Bottom sheet (a centered dialog on a tablet and on desktop) on the native <dialog>, which handles focus trapping and Escape.
 * Vertical margins are !important because a parent `space-y-*` would override them.
 * Toasts are hidden behind an open sheet: say what went wrong inside it, with <SheetError>.
 *
 * On a phone the header can be pulled down to close the sheet. `footer` stays in view under long content:
 * use it for the sheet's main button.
 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useModalDialog();
  const pull = useRef<Pull | null>(null);
  /** Once the body has moved under the title, a line shows where it goes. */
  const [scrolled, setScrolled] = useState(false);

  const place = (offset: number, animate: boolean) => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.style.transition = animate ? "transform var(--dur-fast) var(--ease-out)" : "none";
    dialog.style.transform = offset ? `translateY(${offset}px)` : "";
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || !canPull() || (e.target as HTMLElement).closest("button, a, input")) return;
    pull.current = startPull(e.clientY, e.timeStamp);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pull.current) return;
    const next = movePull(pull.current, e.clientY, e.timeStamp);
    if (next.pull.pulling && !pull.current.pulling) e.currentTarget.setPointerCapture?.(e.pointerId);
    pull.current = next.pull;
    place(next.offset, false);
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const ended = pull.current;
    pull.current = null;
    if (!ended?.pulling) return;
    if (e.type === "pointerup" && pullCloses(ended)) {
      // Out of view first, so closing never shows the sheet jumping back up.
      place(ref.current?.offsetHeight ?? 600, true);
      window.setTimeout(onClose, 160);
    } else place(0, true);
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        // A file picker inside the sheet sends its own "cancel" up here.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
      className="sheet-dialog mx-auto !mb-0 !mt-auto max-h-[88dvh] w-full max-w-none scroll-pt-20 overflow-y-auto overscroll-contain rounded-t-sheet bg-surface p-0 text-ink shadow-sheet backdrop:bg-ink/40 sm:max-w-md md:!mb-auto md:rounded-sheet md:shadow-card"
    >
      <div
        data-sheet-head=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className={`sticky top-0 z-10 touch-none border-b bg-surface px-4 pb-2 pt-2 md:touch-auto ${scrolled ? "border-line" : "border-transparent"}`}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-line md:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-2">
          <h2 tabIndex={-1} data-dialog-title="" className="font-serif text-lg font-medium tracking-[-0.03em] outline-none">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-sheen -mr-1 grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted">
            <X size={22} aria-hidden />
          </button>
        </div>
      </div>
      <div className={footer ? "px-4 pb-4" : "px-4 pb-[calc(24px+env(safe-area-inset-bottom))]"}>{children}</div>
      {footer && (
        <div data-sheet-foot="" className="sticky bottom-0 z-10 space-y-2 border-t border-line bg-surface px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}

/** A failure, next to the button that caused it. Announced when it appears. */
export function SheetError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-inner border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">{children}</p> : null;
}

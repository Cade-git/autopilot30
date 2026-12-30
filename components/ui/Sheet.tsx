"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useModalDialog } from "./useModalDialog";

/**
 * Bottom sheet (a centered dialog on desktop) on the native <dialog>, which handles focus trapping and Escape.
 * Vertical margins are !important because a parent `space-y-*` would override them.
 * Toasts are hidden behind an open sheet: say what went wrong inside it, with <SheetError>.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useModalDialog();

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
      className="sheet-dialog mx-auto !mb-0 !mt-auto max-h-[88dvh] w-full max-w-none scroll-pt-20 overflow-y-auto overscroll-contain rounded-t-sheet bg-surface p-0 text-ink shadow-card backdrop:bg-ink/40 sm:max-w-md lg:!mb-auto lg:rounded-sheet"
    >
      <div data-sheet-head="" className="sticky top-0 z-10 bg-surface px-4 pb-2 pt-2">
        <div className="mx-auto h-1 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-medium tracking-[-0.03em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-sheen -mr-1 grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted">
            <X size={22} aria-hidden />
          </button>
        </div>
      </div>
      <div className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}

/** A failure, next to the button that caused it. Announced when it appears. */
export function SheetError({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-[18px] border border-streak bg-streak-tint px-4 py-3 text-sm text-ink">{children}</p> : null;
}

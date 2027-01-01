"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useModalDialog } from "./useModalDialog";
import { canSlide, slideOut, usePullDown } from "./usePullDown";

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
  /** Once the body has moved under the title, a line shows where it goes. */
  const [scrolled, setScrolled] = useState(false);

  /** The sheet on its way out. */
  const leaving = useRef<Animation | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    return () => {
      // Put away with its tab on its way out, it is closed by the time the tab comes back. Gone already: a choice inside closed it.
      if (dialog?.isConnected) leaving.current?.finish();
      else leaving.current?.cancel();
    };
  }, [ref]);

  /** For Close, the shade, Escape and a pull: on a phone the sheet slides out first. A choice inside it closes it at once. */
  const leave = () => {
    const dialog = ref.current;
    if (leaving.current) return;
    if (!dialog || !canSlide()) return onClose();
    dialog.dataset.leaving = "";
    leaving.current = slideOut(dialog);
    leaving.current.onfinish = () => onClose();
  };
  const pullDown = usePullDown(ref, leave);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        // A file picker inside the sheet sends its own "cancel" up here.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
      className="sheet-dialog mx-auto !mb-0 !mt-auto max-h-[88dvh] w-full max-w-none scroll-pt-20 overflow-y-auto overscroll-contain rounded-t-sheet bg-surface p-0 text-ink shadow-sheet backdrop:bg-ink/40 sm:max-w-md md:!mb-auto md:rounded-sheet md:shadow-card"
    >
      <div
        data-sheet-head=""
        {...pullDown}
        className={`sticky top-0 z-10 touch-none border-b bg-surface px-4 pb-2 pt-2 md:touch-auto ${scrolled ? "border-line" : "border-transparent"}`}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-line md:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-2">
          <h2 tabIndex={-1} data-dialog-title="" className="font-serif text-lg font-medium tracking-[-0.03em] outline-none">{title}</h2>
          <button type="button" onClick={leave} aria-label="Close" className="btn-sheen -mr-1 grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted">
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

"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/**
 * Bottom sheet (a centered dialog on desktop) on the native <dialog>, which handles focus trapping and Escape.
 * Vertical margins are !important because a parent `space-y-*` would override them.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="mx-auto !mb-0 !mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-sheet bg-surface p-0 text-ink shadow-card backdrop:bg-ink/40 sm:max-w-md lg:!mb-auto lg:rounded-sheet"
    >
      <div className="px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto h-1 w-10 rounded-full bg-line" />
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-medium tracking-[-0.03em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-sheen -mr-1 grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted">
            <X size={22} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

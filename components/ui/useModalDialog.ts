"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { lockScroll } from "./lockScroll";

/**
 * Opens a native <dialog> as a modal while it is on screen: the browser keeps focus inside and the page behind still.
 * Afterwards focus goes back to where it was.
 */
export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    const before = document.activeElement;
    dialog?.showModal();
    // The browser would start on the first button, which is Close. Start on the title: that is what a screen reader should say first.
    dialog?.querySelector<HTMLElement>("[data-dialog-title]")?.focus({ preventScroll: true });
    const unlock = lockScroll();
    return () => {
      dialog?.close();
      unlock();
      // Something else may have taken the focus on purpose by now.
      const free = !document.activeElement || document.activeElement === document.body;
      if (free && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  // Safari says nothing when a focused field is removed with the sheet, and the tab bar would stay hidden for a keyboard
  // that has gone. A layout effect ends while the field is still on the page, so the field can report it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => {
      if (document.activeElement instanceof HTMLElement && dialog?.contains(document.activeElement)) document.activeElement.blur();
    };
  }, []);

  return ref;
}

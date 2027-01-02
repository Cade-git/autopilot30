import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { movePull, pullCloses, startPull } from "@/lib/ui/sheetDrag";
import type { Pull } from "@/lib/ui/sheetDrag";

/** Sliding a sheet down is for phones, where it sits at the bottom, and for people who have not asked for less motion. */
export const canSlide = () =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Slides a sheet out of view from wherever it is, also halfway through opening or a pull. It stays there. */
export const slideOut = (sheet: HTMLElement): Animation =>
  sheet.animate({ translate: "0 100%" }, { duration: 140, easing: "ease-out", fill: "forwards" });

/**
 * Lets a sheet be pulled down by its header. `close` runs when it was let go far or fast enough, with the sheet still
 * where the finger left it. Moves `translate`, never `transform`: that one belongs to whatever opens the sheet.
 */
export function usePullDown(sheetRef: RefObject<HTMLElement | null>, close: () => void) {
  const pull = useRef<Pull | null>(null);

  const place = (offset: number, transition: string) => {
    if (!sheetRef.current) return;
    sheetRef.current.style.transition = transition;
    sheetRef.current.style.translate = offset ? `0 ${offset}px` : "";
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse" || !canSlide() || (e.target as HTMLElement).closest("button, a, input")) return;
    pull.current = startPull(e.clientY, e.timeStamp);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!pull.current) return;
    const next = movePull(pull.current, e.clientY, e.timeStamp);
    if (next.pull.pulling && !pull.current.pulling) e.currentTarget.setPointerCapture?.(e.pointerId);
    pull.current = next.pull;
    place(next.offset, "none");
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLElement>) => {
    const ended = pull.current;
    pull.current = null;
    if (!ended?.pulling) return;
    if (e.type === "pointerup" && pullCloses(ended)) close();
    else place(0, "translate var(--dur-fast) var(--ease-out)");
  };

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}

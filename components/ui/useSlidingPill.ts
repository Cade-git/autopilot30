"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Moves a `.sled` behind the selected child with GPU-composited translate3d.
 * Size is applied instantly so iOS Safari never animates width, height, or shadow.
 */
export function useSlidingPill<T extends HTMLElement>(selector: string, selected: string) {
  const root = useRef<T>(null);
  const place = useRef<(animate: boolean) => void>(undefined);

  useLayoutEffect(() => {
    const box = root.current;
    const pill = box?.querySelector<HTMLElement>(".sled");
    if (!box || !pill) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let slide: Animation | undefined;
    let last = "";

    place.current = (animate) => {
      const target = box.querySelector<HTMLElement>(selector);
      pill.hidden = !target;
      if (!target) {
        last = "";
        return;
      }
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = target;
      const next = [x, y, w, h].join();
      if (next === last) return;
      const seen = pill.getBoundingClientRect();
      const frame = box.getBoundingClientRect();
      const from = { x: seen.x - frame.x - box.clientLeft, y: seen.y - frame.y - box.clientTop };
      const moving = !!last && animate && !reduced.matches;
      last = next;
      slide?.cancel();
      const at = (left: number, top: number) => `translate3d(${left}px, ${top}px, 0)`;
      Object.assign(pill.style, { width: `${w}px`, height: `${h}px`, transform: at(x, y) });
      if (!moving) return;
      slide = pill.animate([{ transform: at(from.x, from.y) }, { transform: at(x, y) }], {
        duration: 280,
        easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
      });
    };
    place.current(false);
    const observer = new ResizeObserver(() => place.current?.(false));
    observer.observe(box);
    return () => {
      observer.disconnect();
      slide?.cancel();
    };
  }, [selector]);

  useLayoutEffect(() => place.current?.(true), [selected]);
  return root;
}

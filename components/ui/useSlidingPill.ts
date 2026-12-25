"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Moves a `.sled` element behind the selected child of a container. It stretches toward its
 * target and settles, in a row or a column. `selected` changes whenever the choice does.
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
      // Read where the pill is on screen first, so quick taps carry on from mid-slide.
      const seen = pill.getBoundingClientRect();
      const frame = box.getBoundingClientRect();
      const from = { x: seen.x - frame.x - box.clientLeft, y: seen.y - frame.y - box.clientTop, w: seen.width, h: seen.height };
      const moving = !!last && animate && !reduced.matches;
      last = next;
      slide?.cancel();
      const at = (left: number, top: number) => `translate3d(${left}px, ${top}px, 0)`;
      Object.assign(pill.style, { transform: at(x, y), width: `${w}px`, height: `${h}px` });
      if (!moving) return;

      const dx = x - from.x;
      const dy = y - from.y;
      const across = Math.abs(dx) >= Math.abs(dy);
      const distance = across ? dx : dy;
      const stretch = Math.min(across ? 64 : 20, Math.abs(distance) * 0.46);
      const past = Math.sign(distance) * 2;
      const size = (width: number, height: number) => ({ width: `${width}px`, height: `${height}px` });
      slide = pill.animate(
        [
          { transform: at(from.x, from.y), ...size(from.w, from.h), easing: "cubic-bezier(.35,0,.48,1)" },
          {
            transform: at(from.x + dx * 0.44 - (across ? stretch / 2 : 0), from.y + dy * 0.44 - (across ? 0 : stretch / 2)),
            ...size(w + (across ? stretch : 0), h + (across ? 0 : stretch)),
            offset: 0.38,
            easing: "cubic-bezier(.18,.54,.22,1)",
          },
          { transform: at(x + (across ? past : 0), y + (across ? 0 : past)), ...size(w, h), offset: 0.8, easing: "ease-in-out" },
          { transform: at(x, y), ...size(w, h) },
        ],
        { duration: 390 + Math.min(80, Math.abs(distance) * 0.3) },
      );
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

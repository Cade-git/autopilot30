"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { scrollEdges, tabAfterKey } from "./mealsView";

const FADE = "pointer-events-none absolute inset-y-px z-20 w-9 from-inset to-inset/0 transition-opacity duration-fast";

/**
 * Wraps a pill bar that scrolls sideways. Whichever end has more to show fades out, so a hidden pill reads as
 * "there is more" and not as the end of the bar. The fade is drawn over the bar, inside its border, so the bar keeps
 * its own shape. It never takes a tap.
 *
 * `tabs` adds what a tab bar owes a keyboard: left and right arrows, Home and End.
 */
export function PillFade({ children, tabs = false, className = "" }: { children: ReactNode; tabs?: boolean; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const box = wrap.current?.firstElementChild;
    if (!(box instanceof HTMLElement)) return;
    const read = () => {
      const next = scrollEdges(box);
      setEdges((now) => (now.left === next.left && now.right === next.right ? now : next));
    };
    read();
    box.addEventListener("scroll", read, { passive: true });
    const observer = new ResizeObserver(read);
    observer.observe(box);
    return () => {
      box.removeEventListener("scroll", read);
      observer.disconnect();
    };
  }, []);

  // One stop for the Tab key: the chosen tab. The arrows move between the others, and Tab goes on into the panel.
  // The bar itself does not set this, so it is set here after each draw.
  useEffect(() => {
    if (!tabs) return;
    for (const tab of wrap.current?.querySelectorAll<HTMLElement>("[role='tab']") ?? []) tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
  });

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!tabs || !(event.target instanceof HTMLElement) || event.target.getAttribute("role") !== "tab") return;
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[role='tab']:not([disabled])")];
    const next = tabAfterKey(event.key, all.indexOf(event.target), all.length);
    if (next === null) return;
    event.preventDefault();
    all[next].focus();
    all[next].click();
  }

  return (
    <div ref={wrap} onKeyDown={tabs ? onKeyDown : undefined} className={`relative min-w-0 sm:w-fit sm:max-w-full ${className}`}>
      {children}
      <span aria-hidden data-fade="left" className={`${FADE} left-px rounded-l-full bg-gradient-to-r ${edges.left ? "opacity-100" : "opacity-0"}`} />
      <span aria-hidden data-fade="right" className={`${FADE} right-px rounded-r-full bg-gradient-to-l ${edges.right ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}

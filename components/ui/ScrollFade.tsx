"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Right-edge fade for overflowing pill rows. Disappears when the row is scrolled to the end. */
export function ScrollFade({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const sync = () => {
      const atEnd = node.scrollLeft + node.clientWidth >= node.scrollWidth - 2;
      const overflow = node.scrollWidth > node.clientWidth + 2;
      node.dataset.end = !overflow || atEnd ? "true" : "false";
    };
    sync();
    node.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => {
      node.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={ref} data-no-tab-swipe="" className={`scroll-fade min-w-0 overflow-x-auto overscroll-x-contain pr-4 touch-pan-x touch-pan-y ${className}`}>
      {children}
    </div>
  );
}

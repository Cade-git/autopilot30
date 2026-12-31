"use client";

import { useState, type ReactNode } from "react";
import { FILL_LIST } from "./quizLayout";

/** The part of the last step that scrolls by itself on a wide screen. A thin line shows at its top once it has moved, so the cut there reads as an edge. */
export function FillList({ children }: { children: ReactNode }) {
  const [moved, setMoved] = useState(false);
  return (
    <div data-fill-list="" onScroll={(event) => setMoved(event.currentTarget.scrollTop > 0)} className={`${FILL_LIST} ${moved ? "border-line" : "border-transparent"}`}>
      {children}
    </div>
  );
}

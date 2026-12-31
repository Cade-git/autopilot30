import type { ReactNode } from "react";

/**
 * Short facts on a line with a dot between them: "35 min · 442 kcal · 24 g protein".
 * Where the line wraps, each fact stays whole and no line starts or ends with a dot. The dot is drawn in the gap
 * before its fact, and the gap before the first fact of a line falls outside the box, where it is cut off.
 */
export function DotLine({ items, className = "" }: { items: ReactNode[]; className?: string }) {
  return (
    <span className={`block overflow-hidden ${className}`}>
      <span className="-ml-[0.75em] flex flex-wrap">
        {items.map((item, i) => (
          <span key={i} className="relative whitespace-nowrap pl-[0.75em]">
            {i > 0 && <span aria-hidden className="absolute left-0 w-[0.75em] text-center">·</span>}
            {item}
          </span>
        ))}
      </span>
    </span>
  );
}

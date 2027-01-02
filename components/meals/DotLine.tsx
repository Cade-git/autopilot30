import type { ReactNode } from "react";

/**
 * Short facts on a line with a dot between them: "35 min · 442 kcal · 24 g protein".
 * Where the line wraps, each fact stays whole and no line starts or ends with a dot. The dot is drawn in the gap
 * before its fact, and the gap before the first fact of a line falls outside the box, where it is cut off.
 * `pairs`: four facts that do not fit on one line break two and two, never three and one.
 */
export function DotLine({ items, className = "", pairs = false }: { items: ReactNode[]; className?: string; pairs?: boolean }) {
  const facts = items.map((item, i) => (
    <span key={i} className="relative whitespace-nowrap pl-[0.75em]">
      {i > 0 && <span aria-hidden className="absolute left-0 w-[0.75em] text-center">·</span>}
      {item}
    </span>
  ));
  return (
    <span className={`block overflow-hidden ${className}`}>
      <span className="-ml-[0.75em] flex flex-wrap">
        {pairs ? <><span className="flex">{facts.slice(0, 2)}</span><span className="flex">{facts.slice(2)}</span></> : facts}
      </span>
    </span>
  );
}

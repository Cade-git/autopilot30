"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { askForView, hrefForView, type MealsView } from "./mealsView";

/**
 * A link to one view of Meals. An address with a view in it is a page of its own to the browser, which would be asked for
 * on every open, and each time costs the server two sign-in checks. The plain Meals page is on the device already, so a
 * tap opens that one and says which view to show. The address is still there for a new tab.
 */
export function MealsViewLink({ view, className, children }: { view: MealsView; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Link
      href={hrefForView(view)}
      prefetch={false}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        askForView(view);
        router.push("/meals");
      }}
    >
      {children}
    </Link>
  );
}

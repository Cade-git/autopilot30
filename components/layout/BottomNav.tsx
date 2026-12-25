"use client";

import { CalendarCheck, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/config";

const TABS = [
  { href: "/today", label: "Today", Icon: CalendarCheck },
  { href: "/meals", label: "Meals", Icon: Utensils },
  { href: "/groceries", label: "Groceries", Icon: ShoppingCart },
  { href: "/progress", label: "Progress", Icon: TrendingDown },
];

/** A floating glass bar on phones and tablets; a side rail on desktop. */
export function BottomNav({ alertOnToday }: { alertOnToday: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:inset-y-0 lg:left-0 lg:right-auto lg:mx-0 lg:w-60 lg:border-r lg:border-line lg:bg-white lg:p-4"
    >
      <Link href="/" className="mb-6 mt-2 hidden px-3 text-xl font-bold tracking-[-0.04em] lg:block">{APP_NAME}</Link>
      <div className="flex rounded-full border border-line bg-white/85 p-[5px] shadow-nav backdrop-blur-xl backdrop-saturate-150 lg:flex-col lg:gap-1 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] font-semibold transition-colors lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-[15px] ${
                active ? "bg-brand/15 text-action shadow-[inset_0_0_0_1px_rgba(16,185,129,0.22)]" : "text-ink/75 hover:text-action"
              }`}
            >
              <Icon size={21} strokeWidth={active ? 2.35 : 2} aria-hidden />
              {label}
              {href === "/today" && alertOnToday && (
                <span className="absolute right-[calc(50%-18px)] top-2 size-2.5 rounded-full border-2 border-white bg-streak lg:right-4 lg:top-[19px]">
                  <span className="sr-only">Plan check-in waiting</span>
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

"use client";

import { CalendarCheck, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/config";
import { pillSpring } from "@/components/ui/springs";

const TABS = [
  { href: "/today", label: "Today", Icon: CalendarCheck },
  { href: "/meals", label: "Meals", Icon: Utensils },
  { href: "/groceries", label: "Groceries", Icon: ShoppingCart },
  { href: "/progress", label: "Progress", Icon: TrendingDown },
];

/** Floating ConnecTable glass pill on phones; a side rail with the same sliding sled on desktop. */
export function BottomNav({ alertOnToday }: { alertOnToday: boolean }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[448px] lg:inset-y-0 lg:left-0 lg:right-auto lg:mx-0 lg:w-60 lg:max-w-none lg:border-r lg:border-line lg:bg-surface lg:p-4"
    >
      <div className="pointer-events-none absolute inset-x-[-12px] -top-8 h-8 bg-gradient-to-t from-[rgb(var(--page))] to-transparent lg:hidden" />
      <Link href="/" className="mb-6 mt-2 hidden px-3 font-serif text-xl font-medium tracking-[-0.05em] lg:block">
        {APP_NAME}
      </Link>
      <LayoutGroup id="app-nav">
        <div className="glass-nav flex p-[5px] lg:flex-col lg:gap-1 lg:rounded-[24px] lg:p-1.5">
          {TABS.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] font-semibold lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-[15px] ${
                  active ? "text-link" : "text-[rgb(var(--tab-ink))]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="app-nav-sled"
                    className="nav-sled-pill absolute inset-0"
                    transition={reduce ? { duration: 0.15 } : pillSpring}
                  />
                )}
                <Icon size={21} strokeWidth={active ? 2.35 : 2} className="relative" aria-hidden />
                <span className="relative">{label}</span>
                {href === "/today" && alertOnToday && (
                  <span className="absolute right-[calc(50%-18px)] top-2 size-2.5 rounded-full border-2 border-white bg-accent lg:right-4 lg:top-[19px]">
                    <span className="sr-only">Plan check-in waiting</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
}

"use client";

import { CalendarCheck, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/today", label: "Today", Icon: CalendarCheck },
  { href: "/meals", label: "Meals", Icon: Utensils },
  { href: "/groceries", label: "Groceries", Icon: ShoppingCart },
  { href: "/progress", label: "Progress", Icon: TrendingDown },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30">
      <div className="phone-width flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                active ? "text-brand" : "text-slate-500"
              }`}
            >
              {active && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand" />}
              <Icon size={22} aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

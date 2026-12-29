"use client";

import { CalendarCheck, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { getCheckIn } from "@/lib/checkin";
import { APP_NAME } from "@/lib/config";
import { useApp } from "@/lib/store";
import { useKeyboardOpen } from "@/lib/ui/useKeyboardOpen";
import { isTabPath, TAB_PATHS } from "@/lib/ui/tabNav";
import { getTabPreview, setTabPreview, subscribeTabPreview } from "@/lib/ui/tabPreview";
import { activateTab, getActiveTab, subscribeActiveTab } from "@/lib/ui/tabActive";
import { commitTab, warmTab } from "@/lib/ui/tabWarm";
import { isReady } from "./AppScreen";
import { bendGlass } from "./bendGlass";

const TABS = [
  { href: "/today", label: "Today", Icon: CalendarCheck },
  { href: "/meals", label: "Meals", Icon: Utensils },
  { href: "/groceries", label: "Groceries", Icon: ShoppingCart },
  { href: "/progress", label: "Progress", Icon: TrendingDown },
];

function useDesktopRail() {
  const [rail, setRail] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setRail(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return rail;
}

/** Lives in the root layout so it stays put, and keeps moving, while the screens change. */
export function BottomNav() {
  const { state, today } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const keyboardOpen = useKeyboardOpen();
  const preview = useSyncExternalStore(subscribeTabPreview, getTabPreview, () => null);
  const localTab = useSyncExternalStore(subscribeActiveTab, getActiveTab, () => null);
  useEffect(() => {
    if (!isTabPath(pathname) && pathname !== "/settings") return;
    for (const href of TAB_PATHS) router.prefetch(href);
  }, [pathname, router]);
  const routeTab = isTabPath(pathname) && localTab && isTabPath(localTab) ? localTab : pathname;
  const onAppChrome = TABS.some((t) => t.href === routeTab) || pathname === "/settings";
  if (!onAppChrome) return null;
  if (state?.access === "none") return null;
  const ready = !!state && !!today && isReady(state);
  const shown = preview && isTabPath(preview) ? preview : routeTab;
  return <Bar pathname={shown} alertOnToday={ready ? getCheckIn(state, today) !== null : false} keyboardOpen={keyboardOpen} />;
}

/** A floating glass bar on phones and tablets; a side rail on desktop. */
function Bar({ pathname, alertOnToday, keyboardOpen }: { pathname: string; alertOnToday: boolean; keyboardOpen: boolean }) {
  const router = useRouter();
  const bar = useSlidingPill<HTMLDivElement>("[aria-current]", pathname);
  const rail = useDesktopRail();
  const hideForKeyboard = keyboardOpen && !rail;
  const press = useRef<{ href: string; x: number; y: number } | null>(null);
  useEffect(() => bendGlass(bar.current!), [bar]);

  const cancelPress = () => {
    press.current = null;
    setTabPreview(null);
  };
  return (
    <nav
      aria-label="Main"
      aria-hidden={hideForKeyboard || undefined}
      data-bottom-nav=""
      data-keyboard-hidden={hideForKeyboard ? "true" : "false"}
      className={`fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[448px] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none lg:inset-y-0 lg:left-0 lg:right-auto lg:mx-0 lg:w-60 lg:max-w-none lg:translate-y-0 lg:border-r lg:border-line lg:bg-surface lg:p-4 lg:opacity-100 ${
        hideForKeyboard
          ? "pointer-events-none invisible translate-y-[calc(100%+1.5rem)] opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      <div className="pointer-events-none absolute inset-x-[-12px] -top-8 h-8 bg-gradient-to-t from-[rgb(var(--page))] to-transparent lg:hidden" />
      <Link href="/" className="mb-6 mt-2 hidden min-h-11 items-center gap-2 px-3 font-serif text-xl font-medium tracking-[-0.05em] lg:flex">
        <BrandMark className="size-8" />
        {APP_NAME}
      </Link>
      <div ref={bar} className="glass-nav relative flex rounded-full p-[5px] shadow-[0_9px_30px_rgba(29,29,31,0.11),0_2px_6px_rgba(0,0,0,0.07)] lg:flex-col lg:gap-1 lg:rounded-none lg:p-0 lg:shadow-none">
        <span className="nav-plate" aria-hidden />
        <svg className="nav-rim" aria-hidden focusable="false">
          <defs>
            <linearGradient id="glass-edge" x1="0%" y1="0%" x2="35%" y2="100%">
              <stop stopColor="#fff" />
              <stop offset=".58" stopColor="#aaaaaa72" />
              <stop offset="1" stopColor="#ffffffb8" />
            </linearGradient>
          </defs>
          <path fill="none" stroke="url(#glass-edge)" />
        </svg>
        <span className="sled nav-sled" aria-hidden />
        {TABS.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              draggable={false}
              aria-current={active ? "page" : undefined}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                press.current = { href, x: event.clientX, y: event.clientY };
                setTabPreview(href);
                router.prefetch(href);
                warmTab(href);
              }}
              onPointerMove={(event) => {
                const start = press.current;
                if (!start) return;
                if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelPress();
              }}
              onPointerUp={(event) => {
                const start = press.current;
                press.current = null;
                const moved = start ? Math.hypot(event.clientX - start.x, event.clientY - start.y) : 99;
                const rect = event.currentTarget.getBoundingClientRect();
                const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
                if (!start || start.href !== href || moved > 10 || !inside) {
                  setTabPreview(null);
                  return;
                }
                commitTab(href);
                activateTab(href);
                if (typeof navigator !== "undefined" && navigator.onLine === false) {
                  window.location.assign(href);
                  return;
                }
                if (window.location.pathname !== href) router.push(href);
              }}
              onPointerCancel={cancelPress}
              onPointerLeave={cancelPress}
              onClick={(event) => {
                if (event.detail !== 0) {
                  event.preventDefault();
                  return;
                }
                activateTab(href);
                if (typeof navigator !== "undefined" && navigator.onLine === false) {
                  event.preventDefault();
                  window.location.assign(href);
                }
              }}
              className={`nav-tab flex min-h-[54px] flex-1 select-none rounded-full text-[12px] font-semibold lg:min-h-12 lg:flex-none lg:text-[15px] ${active ? "text-action" : "text-ink/75 hover:text-action"}`}
            >
              <span className="flex flex-1 flex-col items-center justify-center gap-0.5 lg:flex-row lg:justify-start lg:gap-3 lg:px-4">
                <Icon size={22} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                {label}
                {href === "/today" && alertOnToday && (
                  <span className="absolute right-[calc(50%-18px)] top-2 size-2.5 rounded-full border-2 border-white bg-streak motion-safe:animate-[pulse-once_600ms_ease-out] lg:right-4 lg:top-[19px]">
                    <span className="sr-only">Plan check-in waiting</span>
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

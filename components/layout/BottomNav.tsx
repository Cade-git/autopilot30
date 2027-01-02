"use client";

import { CalendarCheck, ShoppingCart, TrendingDown, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { askForView } from "@/components/meals/mealsView";
import { startTransition, useEffect, useOptimistic, useState, useSyncExternalStore } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { getCheckIn } from "@/lib/checkin";
import { isDemo } from "@/lib/demo";
import { APP_NAME } from "@/lib/config";
import { isTabPagerEnabled } from "@/lib/flags";
import { useApp } from "@/lib/store";
import { isTabPath, tabAhead, tabHeading } from "@/lib/ui/tabSwipe";
import { useKeyboardOpen } from "@/lib/ui/useKeyboardOpen";
import { useWarmTabs } from "@/lib/ui/warmTabs";
import { isReady } from "./AppScreen";
import { WarmLink } from "./WarmLink";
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
  const keyboardOpen = useKeyboardOpen();
  if (!state || !today || state.access === "none" || !isReady(state) || !(TABS.some((t) => t.href === pathname) || pathname === "/settings" || pathname === "/meals/import")) return null;
  return <Bar pathname={pathname} alertOnToday={(isDemo(state) ? getCheckIn(state, today) !== null : !!state.settings.newTargets)} keyboardOpen={keyboardOpen} />;
}

/** A floating glass bar on phones and tablets; a side rail on desktop. */
function Bar({ pathname, alertOnToday, keyboardOpen }: { pathname: string; alertOnToday: boolean; keyboardOpen: boolean }) {
  const router = useRouter();
  // Moves the highlight on the tap. It goes back by itself when the visit fails or is replaced by another one.
  const [optimistic, setShown] = useOptimistic(pathname);
  // With the tab pager, the screen changes before the address does, and a swipe says where it is heading.
  const pager = isTabPagerEnabled();
  const ahead = useSyncExternalStore(tabAhead.subscribe, tabAhead.get, () => null);
  const heading = useSyncExternalStore(tabHeading.subscribe, tabHeading.get, () => null);
  const shown = pager && isTabPath(pathname) ? (heading ?? ahead ?? optimistic) : optimistic;
  const bar = useSlidingPill<HTMLDivElement>("[aria-current]", shown);
  const rail = useDesktopRail();
  const warm = useWarmTabs(pathname);
  const hideForKeyboard = keyboardOpen && !rail;
  useEffect(() => bendGlass(bar.current!), [bar]);
  return (
    <>
    {!hideForKeyboard && <div aria-hidden className="tabbar-floor" />}
    <nav
      aria-label="Main"
      aria-hidden={hideForKeyboard || undefined}
      data-bottom-nav=""
      data-keyboard-hidden={hideForKeyboard ? "true" : "false"}
      className={`fixed inset-x-3 bottom-[calc(var(--tabbar-gap)+var(--safe-bottom))] z-nav mx-auto max-w-[448px] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none lg:inset-y-0 lg:left-0 lg:right-auto lg:mx-0 lg:w-60 lg:max-w-none lg:translate-y-0 lg:border-r lg:border-line lg:bg-surface lg:p-4 lg:opacity-100 ${
        hideForKeyboard
          ? "pointer-events-none invisible translate-y-[calc(100%+1.5rem)] opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      <Link href="/" className="mb-6 mt-2 hidden min-h-11 items-center gap-2 px-3 font-serif text-xl font-medium tracking-[-0.05em] lg:flex">
        <BrandMark className="size-8" />
        {APP_NAME}
      </Link>
      <div ref={bar} className="glass-nav relative flex rounded-full p-[5px] shadow-float lg:flex-col lg:gap-1 lg:rounded-none lg:p-0 lg:shadow-none">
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
          const active = shown === href || (href === "/meals" && shown.startsWith("/meals/"));
          /** The kept screen in front, with no swipe about to change it. A tap then only goes back to its top. */
          const inFront = pager && isTabPath(pathname) && !heading && href === (ahead ?? pathname);
          return (
            <WarmLink
              key={href}
              href={href}
              warm={warm.includes(href)}
              draggable={false}
              aria-current={active ? "page" : undefined}
              onClick={(event) => {
                if (!inFront && typeof navigator !== "undefined" && navigator.onLine === false) {
                  event.preventDefault();
                  window.location.assign(href);
                }
              }}
              onNavigate={(event) => {
                event.preventDefault();
                if (inFront) {
                  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                  return;
                }
                askForView(null);
                if (pager && isTabPath(pathname) && isTabPath(href)) {
                  // The kept screen shows now; the address follows. The pager puts the page where that tab was left.
                  tabAhead.set(href);
                  startTransition(() => router.push(href, { scroll: false }));
                  return;
                }
                startTransition(() => {
                  setShown(href);
                  router.push(href, pager ? { scroll: false } : undefined);
                });
              }}
              className={`nav-tab flex min-h-[54px] flex-1 select-none rounded-full text-micro font-semibold lg:min-h-12 lg:flex-none lg:text-body-sm ${active ? "text-link" : "text-ink/75 [@media(hover:hover)]:hover:text-link"}`}
            >
              <span className="flex flex-1 flex-col items-center justify-center gap-0.5 lg:flex-row lg:justify-start lg:gap-3 lg:px-4">
                <Icon size={22} strokeWidth={active ? 2.25 : 2} aria-hidden />
                {label}
                {href === "/today" && alertOnToday && (
                  <span className="absolute right-[calc(50%-18px)] top-2 size-2.5 rounded-full border-2 border-white bg-streak lg:right-4 lg:top-[19px]">
                    <span className="sr-only">{" "}Plan check-in waiting</span>
                  </span>
                )}
              </span>
            </WarmLink>
          );
        })}
      </div>
    </nav>
    </>
  );
}

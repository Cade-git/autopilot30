"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  isTabPath,
  lockDirection,
  rubberBand,
  shouldCommitSwipe,
  startsInEdgeZone,
  swipeBlocked,
  swipeTarget,
  TAB_PATHS,
  tabIndex,
} from "@/lib/ui/tabNav";
import { getActiveTab, setActiveTab, subscribeActiveTab } from "@/lib/ui/tabActive";
import { getTabPreview, setTabPreview, subscribeTabPreview } from "@/lib/ui/tabPreview";
import { activateTab } from "@/lib/ui/tabActive";
import { commitTab, getTabCommit, getTabWarm, subscribeTabCommit, subscribeTabWarm } from "@/lib/ui/tabWarm";
import { TabPaneContext } from "./TabPane";
import { TopBar } from "./TopBar";

const PANES = {
  "/today": { path: "/today" },
  "/meals": { path: "/meals" },
  "/groceries": { path: "/groceries" },
  "/progress": { path: "/progress" },
} as const;

const SCREENS = {
  "/today": dynamic(() => import("@/app/today/page")),
  "/meals": dynamic(() => import("@/app/meals/page")),
  "/groceries": dynamic(() => import("@/app/groceries/page")),
  "/progress": dynamic(() => import("@/app/progress/page")),
} as const;

function showTab(path: string) {
  const next = tabIndex(path);
  if (next < 0) return;
  const track = document.querySelector<HTMLElement>("[data-tab-track]");
  const stage = document.querySelector<HTMLElement>("[data-tab-stage]");
  if (track && stage) {
    track.style.transition = "none";
    track.style.transform = `translate3d(${-next * stage.clientWidth}px, 0, 0)`;
  }
  document.querySelectorAll<HTMLElement>("[data-tab-pane]").forEach((pane, i) => {
    const active = i === next;
    pane.dataset.active = active ? "true" : "false";
    pane.setAttribute("aria-hidden", active ? "false" : "true");
  });
}

function usePreview() {
  return useSyncExternalStore(subscribeTabPreview, getTabPreview, () => null);
}

function moveNavSled(progress: number, fromIndex: number) {
  const nav = document.querySelector<HTMLElement>("[data-bottom-nav]");
  const sled = nav?.querySelector<HTMLElement>(".nav-sled");
  const tabs = nav?.querySelectorAll<HTMLElement>(".nav-tab");
  if (!sled || !tabs || tabs.length < 2) return;
  const from = tabs[fromIndex];
  const toIndex = Math.max(0, Math.min(tabs.length - 1, fromIndex + (progress > 0 ? 1 : progress < 0 ? -1 : 0)));
  const to = tabs[toIndex] ?? from;
  if (!from || !to) return;
  const t = Math.min(1, Math.abs(progress));
  const x = from.offsetLeft + (to.offsetLeft - from.offsetLeft) * t;
  const y = from.offsetTop + (to.offsetTop - from.offsetTop) * t;
  sled.style.transition = "none";
  sled.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

/** Keeps the four tab screens mounted and switches them without a remount. */
export function TabShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const preview = usePreview();
  const warm = useSyncExternalStore(subscribeTabWarm, getTabWarm, () => null);
  const localTab = useSyncExternalStore(subscribeActiveTab, getActiveTab, () => null);
  const [live, setLive] = useState(false);
  const [shellReady, setShellReady] = useState(true);
  const [mounted, setMounted] = useState<string[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    t: number;
    lock: "pending" | "horizontal" | "vertical";
    dx: number;
  } | null>(null);

  useEffect(() => {
    setLive(true);
  }, []);

  useEffect(() => {
    if (isTabPath(pathname)) setActiveTab(pathname);
    else setActiveTab(null);
  }, [pathname]);

  useEffect(() => {
    const path = localTab && isTabPath(localTab) ? localTab : pathname;
    if (live && isTabPath(path)) showTab(path);
  }, [live, localTab, pathname]);

  useEffect(() => subscribeTabCommit(() => {
    const href = getTabCommit();
    if (href) showTab(href);
  }), []);

  useEffect(() => subscribeTabPreview(() => {
    const href = getTabPreview();
    if (href && href === pathname) showTab(href);
  }), [pathname]);

  useEffect(() => {
    if (!isTabPath(pathname)) return;
    setMounted((current) => (current.includes(pathname) ? current : [...current, pathname]));
  }, [pathname]);

  useEffect(() => {
    if (!warm || !isTabPath(warm)) return;
    setMounted((current) => (current.includes(warm) ? current : [...current, warm]));
  }, [warm]);

  useEffect(() => {
    if (!live || !isTabPath(pathname)) return;
    const mountRest = () => setMounted([...TAB_PATHS]);
    const idle = window.requestIdleCallback?.(mountRest, { timeout: 1500 });
    const fallback = window.setTimeout(mountRest, 1500);
    return () => {
      if (idle !== undefined) window.cancelIdleCallback?.(idle);
      window.clearTimeout(fallback);
    };
  }, [live, pathname]);

  useEffect(() => {
    if (!isTabPath(pathname)) return;
    for (const href of TAB_PATHS) router.prefetch(href);
  }, [pathname, router]);

  useEffect(() => {
    if (preview && preview === pathname) setTabPreview(null);
  }, [pathname, preview]);

  const activePath = isTabPath(pathname) && localTab && isTabPath(localTab) ? localTab : pathname;
  const index = Math.max(0, tabIndex(activePath));
  const onTabs = live && shellReady && isTabPath(pathname);

  useEffect(() => {
    const node = stage.current;
    const rail = track.current;
    if (!onTabs || !node || !rail) return;

    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const setX = (px: number, animate: boolean) => {
      const width = node.clientWidth || 1;
      const base = -index * width;
      rail.style.transition = animate && !reduced() ? "transform 280ms cubic-bezier(0.2, 0.9, 0.25, 1)" : "none";
      rail.style.transform = `translate3d(${base + px}px, 0, 0)`;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (startsInEdgeZone(touch.clientX) || swipeBlocked(event.target)) return;
      drag.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, t: performance.now(), lock: "pending", dx: 0 };
      const next = TAB_PATHS[Math.min(TAB_PATHS.length - 1, index + 1)];
      const prev = TAB_PATHS[Math.max(0, index - 1)];
      setMounted((current) => {
        const add = [next, prev].filter((path) => !current.includes(path));
        return add.length ? [...current, ...add] : current;
      });
    };

    const onMove = (event: TouchEvent) => {
      const current = drag.current;
      if (!current) return;
      const touch = [...event.touches].find((item) => item.identifier === current.id);
      if (!touch) return;
      const dx = touch.clientX - current.x;
      const dy = touch.clientY - current.y;
      if (current.lock === "pending") current.lock = lockDirection(dx, dy);
      if (current.lock !== "horizontal") return;
      event.preventDefault();
      const width = node.clientWidth || 1;
      const banded = rubberBand(dx, index);
      current.dx = banded;
      if (reduced()) return;
      setX(banded, false);
      moveNavSled(-banded / width, index);
    };

    const finish = (event: TouchEvent) => {
      const current = drag.current;
      drag.current = null;
      if (!current || current.lock !== "horizontal") {
        setX(0, false);
        return;
      }
      const touch = [...event.changedTouches].find((item) => item.identifier === current.id);
      const dx = current.dx;
      const dt = Math.max(1, performance.now() - current.t);
      const velocity = dx / dt;
      const width = node.clientWidth || 1;
      const next = swipeTarget(index, dx);
      if (next !== index && shouldCommitSwipe(dx, width, velocity)) {
        const href = TAB_PATHS[next];
        setTabPreview(href);
        commitTab(href);
        activateTab(href);
        router.replace(href);
        return;
      }
      setX(0, true);
      moveNavSled(0, index);
      void touch;
    };

    node.addEventListener("touchstart", onStart, { passive: true });
    node.addEventListener("touchmove", onMove, { passive: false });
    node.addEventListener("touchend", finish);
    node.addEventListener("touchcancel", finish);
    setX(0, false);
    return () => {
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", finish);
      node.removeEventListener("touchcancel", finish);
    };
  }, [index, onTabs, router]);

  if (!onTabs) return children;

  return (
    <div className="min-h-dvh lg:pl-60">
      <TopBar />
      <div ref={stage} className="tab-stage overflow-hidden overscroll-x-none" data-tab-stage="">
        <div
          ref={track}
          data-tab-track=""
          className="flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] will-change-transform"
          style={{ width: `${TAB_PATHS.length * 100}%`, transform: `translate3d(-${index * (100 / TAB_PATHS.length)}%, 0, 0)` }}
        >
          {TAB_PATHS.map((path) => {
            const Screen = SCREENS[path];
            const active = path === activePath;
            return (
              <section
                key={path}
                data-tab-pane=""
                data-active={active ? "true" : "false"}
                aria-hidden={!active}
                className="h-full shrink-0 overflow-y-auto overscroll-x-none overscroll-y-contain"
                style={{ width: `${100 / TAB_PATHS.length}%` }}
              >
                {path === pathname ? (
                  <TabPaneContext.Provider value={PANES[path]}>
                    {children}
                  </TabPaneContext.Provider>
                ) : mounted.includes(path) || path === activePath ? (
                  <TabPaneContext.Provider value={PANES[path]}>
                    <Screen />
                  </TabPaneContext.Provider>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

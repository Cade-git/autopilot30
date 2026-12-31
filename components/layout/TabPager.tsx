"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { askForView } from "@/components/meals/mealsView";
import { Activity, Component, startTransition, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentType, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { flushSync } from "react-dom";
import ErrorScreen from "@/app/error";
import { afterIdle } from "@/lib/idle";
import { useApp } from "@/lib/store";
import {
  SWIPE_BLOCKERS,
  TAB_PATHS,
  followOffset,
  liftSpeed,
  neighbourTab,
  readDirection,
  remembersPlace,
  shownTab,
  swipeCommits,
  swipeMayStart,
  tabAhead,
  tabHeading,
} from "@/lib/ui/tabSwipe";
import type { TabPath } from "@/lib/ui/tabSwipe";
import { ScreenSkeleton } from "./ScreenSkeleton";
import { TabPaneContext } from "./tabPane";

const loading = (pathname: TabPath) => function Loading() {
  return <ScreenSkeleton pathname={pathname} />;
};
/** The page files stay where they are, so the address of each tab still works by itself. */
const PAGES: Record<TabPath, ComponentType> = {
  "/today": dynamic(() => import("@/app/today/page"), { loading: loading("/today") }),
  "/meals": dynamic(() => import("@/app/meals/page"), { loading: loading("/meals") }),
  "/groceries": dynamic(() => import("@/app/groceries/page"), { loading: loading("/groceries") }),
  "/progress": dynamic(() => import("@/app/progress/page"), { loading: loading("/progress") }),
};

/** How long the screen takes to settle after the finger lets go. */
const SETTLE_MS = 240;
/** If the address has not followed a switch by now, the visit failed: show what the address says. */
const AHEAD_MS = 5000;

/** A crash in one tab shows the recovery screen there, as the route's own boundary would. */
class PaneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <ErrorScreen reset={() => this.setState({ failed: false })} /> : this.props.children;
  }
}

interface Drag {
  id: number;
  x0: number;
  y0: number;
  x: number;
  at: number;
  prevX: number;
  prevAt: number;
  swiping: boolean;
  to: TabPath | null;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether the touch began on something with a sideways or drag gesture of its own. */
function startsOnBlocker(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  if (document.documentElement.dataset.keyboardOpen === "true" || document.querySelector("dialog[open]")) return true;
  const blocker = target.closest(SWIPE_BLOCKERS);
  if (!blocker) return false;
  // A row of pills that fits has nothing to scroll: a swipe over it moves between tabs.
  return !(blocker.classList.contains("pill-track") && blocker.scrollWidth <= blocker.clientWidth + 1);
}

/**
 * Keeps the four tab screens alive, so each is as it was left, and lets a sideways swipe move between them.
 * The addresses do not change: a tap, a swipe, Back and a typed address all end on the same routes as before.
 * Off the tabs (Settings and the rest) it draws the route as usual and keeps the tabs waiting.
 */
export function TabPager({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, accountUser } = useApp();
  const ahead = useSyncExternalStore(tabAhead.subscribe, tabAhead.get, () => null);
  const shown = shownTab(pathname, ahead);
  const ready = !!state?.profile;

  /** Tabs other than the one showing join once the first screen is up and the phone is idle. */
  const [alive, setAlive] = useState(false);
  /** The neighbour that is on screen beside the tab while a finger drags. */
  const [peek, setPeek] = useState<TabPath | null>(null);
  /** Goes up each time Today is left, so it opens on today, at the top, next time. */
  const [todayVisit, setTodayVisit] = useState(0);
  /** Goes up when a different person signs in, so no tab carries over what the last one had open. */
  const [owner, setOwner] = useState(accountUser);
  const [epoch, setEpoch] = useState(0);
  if (accountUser && accountUser !== owner) {
    setOwner(accountUser);
    if (owner) setEpoch(epoch + 1);
  }

  const panes = useRef<Partial<Record<TabPath, HTMLDivElement | null>>>({});
  const scrolls = useRef<Partial<Record<TabPath, number>>>({});
  const showing = useRef<TabPath | null>(shown);
  const drag = useRef<Drag | null>(null);
  const settling = useRef(false);
  const swipedAt = useRef(0);

  useEffect(() => {
    if (!ready || alive || !shown) return;
    return afterIdle(() => startTransition(() => setAlive(true)), 2500);
  }, [ready, alive, shown]);

  // Somebody who asked for a view of Meals and then went elsewhere gets Meals as they left it next time.
  useEffect(() => {
    if (pathname !== "/meals") askForView(null);
  }, [pathname]);

  // The address caught up, left the tabs, or never followed.
  useEffect(() => {
    if (!ahead) return;
    if (pathname === ahead || !shown) return tabAhead.set(null);
    const timer = window.setTimeout(() => tabAhead.set(null), AHEAD_MS);
    return () => window.clearTimeout(timer);
  }, [ahead, pathname, shown]);

  useEffect(() => {
    const remember = () => {
      if (showing.current && !settling.current) scrolls.current[showing.current] = window.scrollY;
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, []);

  // A tab came on screen: put it where it was left, before the browser paints.
  useLayoutEffect(() => {
    const from = showing.current;
    showing.current = shown;
    if (from === shown) return;
    // The pager places a tab itself. Left to the browser, Back would use where the page was when the address
    // changed, which is a moment after the tab did. Screens outside the tabs keep the browser's own memory.
    window.history.scrollRestoration = shown ? "manual" : "auto";
    for (const pane of Object.values(panes.current)) {
      if (!pane) continue;
      pane.style.transform = "";
      pane.style.transition = "";
      pane.style.willChange = "";
      pane.scrollTop = 0;
    }
    if (from === "/today") setTodayVisit((n) => n + 1);
    if (shown) window.scrollTo(0, remembersPlace(shown) ? (scrolls.current[shown] ?? 0) : 0);
  }, [shown]);

  const place = (dx: number, to: TabPath | null, animate: boolean) => {
    const width = window.innerWidth;
    const here = shown ? panes.current[shown] : null;
    const there = to ? panes.current[to] : null;
    const transition = animate ? `transform ${SETTLE_MS}ms var(--ease-out)` : "none";
    if (here) {
      here.style.transition = transition;
      here.style.transform = dx ? `translate3d(${followOffset(dx, !!to)}px,0,0)` : "";
    }
    if (there) {
      there.style.transition = transition;
      there.style.transform = `translate3d(${dx + (dx < 0 || (dx === 0 && there.dataset.side === "right") ? width : -width)}px,0,0)`;
    }
  };

  const showBeside = (to: TabPath | null, dx: number) => {
    if (to !== peek) flushSync(() => setPeek(to));
    const there = to ? panes.current[to] : null;
    if (!there || !to) return;
    there.dataset.side = dx < 0 ? "right" : "left";
    there.scrollTop = remembersPlace(to) ? (scrolls.current[to] ?? 0) : 0;
  };

  const go = (to: TabPath) => {
    // The screen being left is let go of by React as it hides, so it is put straight now, in the same frame.
    const leaving = shown ? panes.current[shown] : null;
    if (leaving) {
      leaving.style.transition = "none";
      leaving.style.transform = "";
      leaving.style.willChange = "";
    }
    flushSync(() => {
      tabHeading.set(null);
      tabAhead.set(to);
      setPeek(null);
    });
    startTransition(() => router.push(to, { scroll: false }));
  };

  const settle = (dx: number, to: TabPath | null, commit: boolean) => {
    const width = window.innerWidth;
    settling.current = true;
    if (commit && to) tabHeading.set(to);
    place(commit ? (dx < 0 ? -width : width) : 0, to, true);
    window.setTimeout(() => {
      settling.current = false;
      if (commit && to) go(to);
      else {
        place(0, null, false);
        setPeek(null);
      }
    }, SETTLE_MS + 20);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch" || !e.isPrimary || !shown || settling.current || drag.current) return;
    if (!swipeMayStart(e.clientX, window.innerWidth, startsOnBlocker(e.target))) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, at: e.timeStamp, prevX: e.clientX, prevAt: e.timeStamp, swiping: false, to: null };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || !shown) return;
    const dx = e.clientX - d.x0;
    if (!d.swiping) {
      const direction = readDirection(dx, e.clientY - d.y0);
      if (!direction) return;
      if (direction === "scroll") {
        drag.current = null;
        return;
      }
      d.swiping = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    d.prevX = d.x;
    d.prevAt = d.at;
    d.x = e.clientX;
    d.at = e.timeStamp;
    // With less motion asked for, nothing follows the finger: the tab changes when it lets go.
    if (reducedMotion()) return;
    const to = neighbourTab(shown, dx);
    if (to !== d.to) {
      if (d.to) place(0, d.to, false);
      d.to = to;
      showBeside(to, dx);
    }
    const here = panes.current[shown];
    if (here) here.style.willChange = "transform";
    place(dx, to, false);
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.swiping || !shown) return;
    swipedAt.current = e.timeStamp;
    const dx = d.x - d.x0;
    const speed = liftSpeed(d.x, d.prevX, d.at, d.prevAt, e.timeStamp);
    const to = neighbourTab(shown, dx);
    const commit = e.type === "pointerup" && !!to && swipeCommits(dx, speed, window.innerWidth);
    if (reducedMotion()) {
      if (commit && to) go(to);
      return;
    }
    settle(dx, to, commit);
  };

  return (
    <>
      <div
        data-tab-pager=""
        hidden={!shown}
        className="tab-pager"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          // The lift that ends a swipe is not a tap on whatever was under the finger.
          if (e.timeStamp - swipedAt.current < 80) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {TAB_PATHS.map((tab) => {
          const here = tab === shown;
          const beside = tab === peek && !here;
          if (!here && !beside && !alive) return null;
          const Page = PAGES[tab];
          return (
            <Activity key={`${epoch}:${tab}:${tab === "/today" ? todayVisit : 0}`} mode={here || beside ? "visible" : "hidden"}>
              <div
                ref={(el) => {
                  panes.current[tab] = el;
                }}
                data-tab-pane={tab}
                className={beside ? "tab-pane-beside" : undefined}
                aria-hidden={beside || undefined}
                inert={beside}
              >
                <TabPaneContext.Provider value={tab}>
                  <PaneBoundary>
                    <Page />
                  </PaneBoundary>
                </TabPaneContext.Provider>
              </div>
            </Activity>
          );
        })}
      </div>
      {!shown && children}
    </>
  );
}

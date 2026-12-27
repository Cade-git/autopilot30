"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { FrozenRouter } from "./FrozenRouter";
import "./settings.css";

const spring = { type: "spring" as const, stiffness: 380, damping: 38 };

type SlideDir = "push" | "pop" | "none";

const slideVariants = {
  enter: (dir: SlideDir) => ({
    transform: dir === "push" ? "translate3d(100%, 0, 0)" : dir === "pop" ? "translate3d(-30%, 0, 0)" : "translate3d(0, 0, 0)",
  }),
  center: { transform: "translate3d(0, 0, 0)" },
  exit: (dir: SlideDir) => ({
    transform: dir === "push" ? "translate3d(-30%, 0, 0)" : dir === "pop" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
  }),
};

function PresenceLayer({
  children,
  dir,
  route,
  scrollMap,
  pinnedRef,
}: {
  children: ReactNode;
  dir: MutableRefObject<SlideDir>;
  route: string;
  scrollMap: MutableRefObject<Map<string, number>>;
  pinnedRef: MutableRefObject<boolean>;
}) {
  const present = useIsPresent();
  const ref = useRef<HTMLDivElement>(null);
  const frozenChildren = useRef(children);
  if (present) frozenChildren.current = children;
  const pinned = pinnedRef.current;
  const scrollY = scrollMap.current.get(route) ?? 0;

  useLayoutEffect(() => {
    const page = ref.current?.parentElement;
    if (!page) return;
    const pushing = dir.current === "push";
    const popping = dir.current === "pop";
    if (present) {
      page.style.position = pinned ? "absolute" : "relative";
      page.style.inset = pinned ? "0" : "";
      page.style.zIndex = pushing ? "2" : "1";
      page.style.pointerEvents = "";
      return;
    }
    page.style.position = "absolute";
    page.style.inset = "0";
    page.style.zIndex = popping ? "2" : "0";
    page.style.pointerEvents = "none";
  }, [present, dir, pinned]);

  return (
    <div ref={ref}>
      <div
        className="settings-stack-scroll"
        style={pinned ? { transform: `translate3d(0, ${-scrollY}px, 0)` } : undefined}
      >
        <FrozenRouter>{present ? children : frozenChildren.current}</FrozenRouter>
      </div>
    </div>
  );
}

export function SettingsStack({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/settings";
  const reduce = useReducedMotion();
  const previous = useRef(pathname);
  const dir = useRef<SlideDir>("none");
  const pageCache = useRef(new Map<string, ReactNode>());
  const scrollMap = useRef(new Map<string, number>());
  const pathRef = useRef(pathname);
  const stackRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(false);
  const restoreRef = useRef(false);
  const [pinned, setPinned] = useState(false);
  pathRef.current = pathname;

  if (previous.current !== pathname) {
    dir.current = pathname !== "/settings" && previous.current === "/settings" ? "push"
      : pathname === "/settings" && previous.current !== "/settings" ? "pop" : "none";
    if (!scrollMap.current.has(previous.current)) {
      scrollMap.current.set(previous.current, typeof window === "undefined" ? 0 : window.scrollY);
    }
    previous.current = pathname;
  }
  pageCache.current.set(pathname, children);

  const pin = () => {
    if (typeof window === "undefined") return;
    if (!pinnedRef.current && !scrollMap.current.has(pathRef.current)) {
      scrollMap.current.set(pathRef.current, window.scrollY);
    }
    pinnedRef.current = true;
    const stack = stackRef.current;
    stack?.classList.add("is-pinned");
    stack?.querySelectorAll<HTMLElement>("[data-settings-route]").forEach((page) => {
      const route = page.dataset.settingsRoute ?? pathRef.current;
      const y = scrollMap.current.get(route) ?? 0;
      const scroller = page.querySelector<HTMLElement>(".settings-stack-scroll");
      if (scroller) scroller.style.transform = `translate3d(0, ${-y}px, 0)`;
    });
    window.scrollTo(0, 0);
    setPinned(true);
  };

  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    scrollMap.current.set(pathRef.current, window.scrollY);

    const onScroll = () => {
      if (pinnedRef.current) return;
      scrollMap.current.set(pathRef.current, window.scrollY);
    };
    const onPopState = () => {
      pin();
    };
    const isSettingsNav = (target: Element | null) => {
      if (!target) return false;
      const back = target.closest('button[aria-label="Back"]');
      const href = target.closest("a")?.getAttribute("href") ?? "";
      return !!back || href.startsWith("/settings");
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!isSettingsNav(event.target as Element | null) || pinnedRef.current) return;
      scrollMap.current.set(pathRef.current, window.scrollY);
    };
    const onClick = (event: MouseEvent) => {
      if (!isSettingsNav(event.target as Element | null)) return;
      pin();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPopState);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onClick, true);
      history.scrollRestoration = previousRestoration;
    };
  }, []);

  useLayoutEffect(() => {
    if (dir.current === "none") return;
    pin();
  }, [pathname]);

  useLayoutEffect(() => {
    if (pinned || !restoreRef.current) return;
    restoreRef.current = false;
    stackRef.current?.classList.remove("is-pinned");
    stackRef.current?.querySelectorAll<HTMLElement>(".settings-stack-scroll").forEach((node) => {
      node.style.transform = "";
    });
    window.scrollTo(0, scrollMap.current.get(pathname) ?? 0);
  }, [pinned, pathname]);

  const finishTransition = () => {
    pinnedRef.current = false;
    restoreRef.current = true;
    setPinned(false);
  };

  if (reduce) {
    return (
      <div ref={stackRef} className={`settings-stack${pinned ? " is-pinned" : ""}`}>
        <AnimatePresence initial={false} onExitComplete={finishTransition}>
          <motion.div
            key={pathname}
            data-settings-route={pathname}
            className="settings-stack-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <PresenceLayer dir={dir} route={pathname} scrollMap={scrollMap} pinnedRef={pinnedRef}>
              {pageCache.current.get(pathname) ?? children}
            </PresenceLayer>
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div ref={stackRef} className={`settings-stack${pinned ? " is-pinned" : ""}`}>
      <AnimatePresence initial={false} custom={dir.current} onExitComplete={finishTransition}>
        <motion.div
          key={pathname}
          data-settings-route={pathname}
          className="settings-stack-page"
          custom={dir.current}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={spring}
        >
          <PresenceLayer dir={dir} route={pathname} scrollMap={scrollMap} pinnedRef={pinnedRef}>
            {pageCache.current.get(pathname) ?? children}
          </PresenceLayer>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

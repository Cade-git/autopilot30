"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type MutableRefObject, type ReactNode } from "react";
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
}: {
  children: ReactNode;
  dir: MutableRefObject<SlideDir>;
}) {
  const present = useIsPresent();
  const ref = useRef<HTMLDivElement>(null);
  const frozenChildren = useRef(children);
  if (present) frozenChildren.current = children;

  useLayoutEffect(() => {
    const page = ref.current?.parentElement;
    if (!page) return;
    const pushing = dir.current === "push";
    const popping = dir.current === "pop";
    if (present) {
      page.style.position = "relative";
      page.style.inset = "";
      page.style.zIndex = pushing ? "2" : "1";
      page.style.pointerEvents = "";
      return;
    }
    page.style.position = "absolute";
    page.style.inset = "0";
    page.style.zIndex = popping ? "2" : "0";
    page.style.pointerEvents = "none";
  }, [present, dir]);

  return (
    <div ref={ref}>
      <FrozenRouter>{present ? children : frozenChildren.current}</FrozenRouter>
    </div>
  );
}

export function SettingsStack({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/settings";
  const reduce = useReducedMotion();
  const previous = useRef(pathname);
  const dir = useRef<SlideDir>("none");
  const pageCache = useRef(new Map<string, ReactNode>());
  if (previous.current !== pathname) {
    dir.current = pathname !== "/settings" && previous.current === "/settings" ? "push"
      : pathname === "/settings" && previous.current !== "/settings" ? "pop" : "none";
    previous.current = pathname;
  }
  pageCache.current.set(pathname, children);

  if (reduce) {
    return (
      <div className="settings-stack">
        <AnimatePresence initial={false}>
          <motion.div
            key={pathname}
            className="settings-stack-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <PresenceLayer dir={dir}>{pageCache.current.get(pathname) ?? children}</PresenceLayer>
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="settings-stack">
      <AnimatePresence initial={false} custom={dir.current}>
        <motion.div
          key={pathname}
          className="settings-stack-page"
          custom={dir.current}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={spring}
        >
          <PresenceLayer dir={dir}>{pageCache.current.get(pathname) ?? children}</PresenceLayer>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, motionEngine, useReducedMotion } from "@/components/ui/motion";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { resolveBuildId } from "@/lib/buildId";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "@/lib/review/workoutGate";
import { afterIdle } from "@/lib/idle";
import { askServerNext } from "@/lib/savedPages";
import { useApp } from "@/lib/store";
import {
  VERSION_POLL_MS,
  deployIdForUpdate,
  fetchRemoteBuildId,
  hasBottomNav,
  overlayIsOpen,
  readSeenBuildId,
  readSessionDismissed,
  shouldHoldUpdateBanner,
  shouldReloadOnControllerChange,
  shouldShowUpdateBanner,
  updateAvailable,
  writeSeenBuildId,
  writeSessionDismissed,
} from "@/lib/update";
import "./UpdateBanner.css";

const spring = { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.85 };

function waitingWorker(registration: ServiceWorkerRegistration | undefined | null): ServiceWorker | null {
  if (!registration?.waiting) return null;
  if (!navigator.serviceWorker.controller) return null;
  return registration.waiting;
}

/** Detects a waiting service worker or a new deploy and offers one refresh per build. */
export function UpdateBanner() {
  const pathname = usePathname() ?? "";
  const app = useApp();
  const reduce = useReducedMotion();
  const loadedId = resolveBuildId();
  const [remoteId, setRemoteId] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [heldTick, setHeldTick] = useState(0);
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloaded = useRef(false);
  const updateRequested = useRef(false);

  const refreshWaiting = useCallback(async () => {
    if (!("serviceWorker" in navigator)) return;
    try {
      const registration = (await navigator.serviceWorker.getRegistration()) ?? registrationRef.current;
      if (!registration) return;
      registrationRef.current = registration;
      void registration.update().catch(() => {});
      setWaiting(Boolean(waitingWorker(registration)));
    } catch {
      setWaiting(false);
    }
  }, []);

  /** Coming back to the app fires several events at once. They share one question. */
  const asking = useRef<Promise<void> | null>(null);
  const checkVersion = useCallback((again = false): Promise<void> => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return Promise.resolve();
    if (asking.current && !again) return asking.current;
    const ask = (async () => {
      const id = await fetchRemoteBuildId();
      if (id) setRemoteId(id);
      await refreshWaiting();
    })().finally(() => {
      if (asking.current === ask) asking.current = null;
    });
    asking.current = ask;
    return ask;
  }, [refreshWaiting]);

  useEffect(() => afterIdle(() => {
    void checkVersion();
  }), [checkVersion]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void checkVersion();
    };
    const onFocus = () => {
      void checkVersion();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    // The app also opens without a connection, so the first check may have failed.
    window.addEventListener("online", onFocus);
    // The worker refreshed the page behind the saved copy and got a newer release (public/sw.js).
    const onWorker = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === "NEW_RELEASE") void checkVersion(true);
    };
    const workers = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    workers?.addEventListener("message", onWorker);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkVersion();
    }, VERSION_POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      workers?.removeEventListener("message", onWorker);
      window.clearInterval(timer);
    };
  }, [checkVersion]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let cancelled = false;
    const watch = (registration: ServiceWorkerRegistration) => {
      registrationRef.current = registration;
      const onUpdateFound = () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            setWaiting(true);
          }
        });
      };
      registration.addEventListener("updatefound", onUpdateFound);
      if (waitingWorker(registration)) setWaiting(true);
      return () => registration.removeEventListener("updatefound", onUpdateFound);
    };

    let stopWatch: (() => void) | undefined;
    const stopIdle = afterIdle(() => {
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (cancelled || !registration) return;
        stopWatch = watch(registration);
      });
    });
    let hadController = Boolean(navigator.serviceWorker.controller);
    const onController = () => {
      const reload = shouldReloadOnControllerChange({
        hadController,
        updateRequested: updateRequested.current,
      });
      hadController = true;
      if (!reload || reloaded.current) return;
      reloaded.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onController);
    return () => {
      cancelled = true;
      stopIdle();
      stopWatch?.();
      navigator.serviceWorker.removeEventListener("controllerchange", onController);
    };
  }, []);

  const available = updateAvailable({ clientBuildId: loadedId, remoteBuildId: remoteId, waitingWorker: waiting });
  // Only while there is something to offer: watching the whole page would otherwise cost a little on every tap.
  useEffect(() => {
    if (!available) return;
    const bump = () => setHeldTick((n) => n + 1);
    const stopWorkout = subscribeGuidedWorkout(bump);
    let observer: MutationObserver | undefined;
    const stopIdle = afterIdle(() => {
      observer = new MutationObserver(bump);
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open", "aria-modal"] });
      bump(); // a sheet may have opened or closed while this was waiting
    });
    window.addEventListener("popstate", bump);
    return () => {
      stopIdle();
      stopWorkout();
      observer?.disconnect();
      window.removeEventListener("popstate", bump);
    };
  }, [available]);

  const search = typeof window === "undefined" ? "" : window.location.search;
  const held = shouldHoldUpdateBanner({
    pathname,
    search,
    demoSession: typeof window !== "undefined" && demoSessionActive(),
    filmingSession: typeof window !== "undefined" && filmingSessionActive(),
    overlayOpen: typeof document !== "undefined" && overlayIsOpen(document),
    workoutActive: guidedWorkoutActive(),
  });
  void heldTick;

  const deployId = deployIdForUpdate({ clientBuildId: loadedId, remoteBuildId: remoteId, waitingWorker: waiting });
  const seen = typeof window === "undefined" ? null : readSeenBuildId(window.localStorage);
  const sessionDismissed = typeof window === "undefined" ? false : readSessionDismissed(window.sessionStorage, deployId);
  const show = shouldShowUpdateBanner({
    updateAvailable: available,
    held,
    seenBuildId: seen,
    deployId,
    sessionDismissed,
    alreadyVisible: visible,
  });

  useEffect(() => {
    if (!show) {
      if (!available || held) setVisible(false);
      return;
    }
    setVisible(true);
  }, [show, available, held]);

  const reloadOnce = useCallback(() => {
    if (reloaded.current) return;
    reloaded.current = true;
    window.location.reload();
  }, []);

  const applyUpdate = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await Promise.race([app.flushSync(), new Promise((resolve) => window.setTimeout(resolve, 1500))]);
    } catch {
      // Local writes already landed in localStorage on every change.
    }
    // Hidden for this visit only: if the old copy opens anyway because the server can't be reached, it is offered again.
    writeSessionDismissed(window.sessionStorage, deployId);
    updateRequested.current = true;
    await askServerNext();
    const worker = waitingWorker(registrationRef.current);
    if (worker) {
      worker.postMessage({ type: "SKIP_WAITING" });
      window.setTimeout(reloadOnce, 2000);
      return;
    }
    window.setTimeout(reloadOnce, reduce ? 0 : 180);
  }, [app, deployId, leaving, reduce, reloadOnce]);

  const dismiss = useCallback(() => {
    writeSeenBuildId(window.localStorage, deployId);
    writeSessionDismissed(window.sessionStorage, deployId);
    setLeaving(true);
  }, [deployId]);

  const nav = hasBottomNav(pathname);
  const enter = reduce
    ? { opacity: 0, transform: "translate3d(0, 0, 0)" }
    : { opacity: 0, transform: "translate3d(0, 12px, 0)" };
  const shown = { opacity: 1, transform: "translate3d(0, 0, 0)" };
  const exit = reduce
    ? { opacity: 0, transform: "translate3d(0, 0, 0)" }
    : { opacity: 0, transform: "translate3d(0, 12px, 0)" };

  return (
    <div className="update-banner-slot" data-nav={nav ? "true" : "false"}>
      <AnimatePresence>
        {visible && show && !leaving ? (
          <motion.div
            key={deployId}
            className="update-banner"
            role="status"
            aria-live="polite"
            initial={motionEngine() ? enter : false}
            animate={shown}
            exit={exit}
            transition={reduce ? { duration: 0.18 } : spring}
          >
            <button type="button" className="update-banner-main" onClick={() => void applyUpdate()}>
              <span className="update-banner-dot" aria-hidden />
              <span className="update-banner-copy">New update available</span>
              <span className="update-banner-refresh">Refresh</span>
            </button>
            <button
              type="button"
              className="update-banner-close"
              aria-label="Dismiss update"
              onClick={(event) => {
                event.stopPropagation();
                dismiss();
              }}
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

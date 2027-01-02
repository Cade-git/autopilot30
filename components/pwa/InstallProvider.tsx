"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { INSTALL_ADDED_KEY, INSTALL_CARD_KEY, installCardOver, installPlace, isStandaloneDisplay, writeInstallCard, type InstallPlace } from "@/lib/pwa";
import { useApp } from "@/lib/store";
import { onDemand } from "@/lib/ui/onDemand";
import { takePromptSlot } from "@/lib/ui/promptCoordinator";

const { OnDemand: HomeScreenGuide, warm: warmGuide } = onDemand(() => import("./HomeScreenGuide").then((mod) => mod.HomeScreenGuide));

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallContextValue {
  /** True in the app on the Home Screen, and after the browser said it was added. Null until the browser has said. */
  installed: boolean | null;
  place: InstallPlace | null;
  /** The browser can ask its own install question right now. */
  native: boolean;
  /** The browser may still bring its install question: it comes a moment after the page. */
  nativeComing: boolean;
  /** The card on Today has had its answer or its day. Null until the device has said. */
  cardOver: boolean | null;
  /** The steps, or the browser's own question when it has one. Opened from the card, closing it is the card's answer. */
  openGuide: (from?: "card") => void;
  /** Fetches the steps as the finger comes down. */
  warmGuide: () => void;
  cardSeen: () => void;
  closeCard: () => void;
}

const nothing = () => {};
const InstallContext = createContext<InstallContextValue>({
  installed: null, place: null, native: false, nativeComing: false, cardOver: null, openGuide: nothing, warmGuide: nothing, cardSeen: nothing, closeCard: nothing,
});
export const useInstall = () => useContext(InstallContext);

/** Null when the browser blocks storage. */
function localBox(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readAdded(): boolean {
  try {
    return localBox()?.getItem(INSTALL_ADDED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeAdded(added: boolean): void {
  try {
    if (added) localBox()?.setItem(INSTALL_ADDED_KEY, "1");
    else localBox()?.removeItem(INSTALL_ADDED_KEY);
  } catch {
    // Then it is known for as long as the page is open.
  }
}

/** How long the other cards wait for the browser's install question, counted from the start of the app. */
const QUESTION_WAIT_MS = 3000;

/** The button that had the focus is gone with the card: go on from the page's title. */
function focusPageTitle(): void {
  window.setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    // The other tabs stay in the page, hidden.
    const title = [...document.querySelectorAll<HTMLElement>("h1")].find((h1) => h1.getClientRects().length > 0);
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
  }, 60);
}

/** Lives at the root because `beforeinstallprompt` fires once, soon after page load. */
export function InstallProvider({ children }: { children: ReactNode }) {
  const { today, updateSettings } = useApp();
  const pathname = usePathname() ?? "";
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [nativeComing, setNativeComing] = useState(false);
  const [standalone, setStandalone] = useState<boolean | null>(null);
  const [added, setAdded] = useState(false);
  const [place, setPlace] = useState<InstallPlace | null>(null);
  const [closed, setClosed] = useState(false);
  const [over, setOver] = useState<boolean | null>(null);
  const [open, setOpen] = useState<{ from?: "card"; pathname: string } | null>(null);
  /** The steps were really on screen: when they could not load, nothing was answered. */
  const shown = useRef(false);
  /** The browser's own question can be asked only once. */
  const asked = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    let addedNow = false;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
      setNativeComing(false);
      if (addedNow) return;
      // It can be installed, so an app added on an earlier visit has been removed since.
      writeAdded(false);
      setAdded(false);
    };
    const onInstalled = () => {
      addedNow = true;
      writeAdded(true);
      writeInstallCard("closed", localBox());
      setAdded(true);
      setClosed(true);
      setPromptEvent(null);
      setOpen(null);
    };
    const display = window.matchMedia("(display-mode: standalone)");
    const look = () => setStandalone(isStandaloneDisplay(display.matches, (window.navigator as Navigator & { standalone?: boolean }).standalone));
    setPlace(installPlace(navigator.userAgent, navigator.platform, navigator.maxTouchPoints));
    setAdded(readAdded());
    look();
    display.addEventListener?.("change", look);
    window.addEventListener("pageshow", look);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // Firefox and the iPhone never ask, so nothing waits for them.
    const asks = "onbeforeinstallprompt" in window;
    setNativeComing(asks);
    const limit = asks ? window.setTimeout(() => setNativeComing(false), QUESTION_WAIT_MS) : undefined;
    return () => {
      window.clearTimeout(limit);
      display.removeEventListener?.("change", look);
      window.removeEventListener("pageshow", look);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    const read = () => setOver(installCardOver(localBox(), today));
    const other = (e: StorageEvent) => {
      if (e.key === INSTALL_CARD_KEY) read();
    };
    read();
    window.addEventListener("storage", other);
    return () => window.removeEventListener("storage", other);
  }, [today]);

  const installed = standalone === null ? null : standalone || added;
  const cardSeen = useCallback(() => writeInstallCard(today, localBox()), [today]);
  const closeCard = useCallback(() => {
    writeInstallCard("closed", localBox());
    // Where the card before this one kept its answer, so an older copy of the app knows it too. Both stay on this
    // device: settings never sync (lib/sync.ts), so the card can return once Safari has cleared the site's storage.
    updateSettings({ installBannerDismissed: true });
    setClosed(true);
    focusPageTitle();
  }, [updateSettings]);

  const openGuide = useCallback((from?: "card") => {
    if (installed !== false) return;
    takePromptSlot(from ? "install" : "guide", today);
    if (!promptEvent) {
      shown.current = false;
      setOpen({ from, pathname });
      return;
    }
    if (asked.current === promptEvent) return;
    asked.current = promptEvent;
    const answered = () => {
      if (from) closeCard();
    };
    void promptEvent.prompt().then(() => promptEvent.userChoice).then(answered, nothing).finally(() => setPromptEvent(null));
  }, [closeCard, installed, pathname, promptEvent, today]);

  // Going to another page closes it, which is no answer.
  const openNow = !!open && open.pathname === pathname && installed === false;
  useEffect(() => {
    if (open && !openNow) setOpen(null);
  }, [open, openNow]);

  /** Closing the steps answers the card they were opened from. Going through to the end answers it from anywhere. */
  const closeGuide = (answer: boolean) => {
    setOpen(null);
    if (answer && shown.current) closeCard();
  };

  const value = useMemo(
    () => ({ installed, place, native: !!promptEvent, nativeComing, cardOver: closed || over, openGuide, warmGuide, cardSeen, closeCard }),
    [cardSeen, closeCard, closed, installed, nativeComing, openGuide, over, place, promptEvent],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      {openNow && (
        <HomeScreenGuide
          place={place ?? "desktop"}
          onShown={() => { shown.current = true; }}
          onClose={() => closeGuide(!!open.from)}
          onDone={() => closeGuide(true)}
        />
      )}
    </InstallContext.Provider>
  );
}

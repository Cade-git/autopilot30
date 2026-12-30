"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { GuideKind } from "@/components/install/AddToHomeSheet";
import { afterIdle } from "@/lib/idle";
import type { InstallPlace } from "@/lib/pwa";
import { useApp } from "@/lib/store";
import { countA2hs } from "@/lib/ui/a2hsEvents";
import { takePromptSlot } from "@/lib/ui/promptCoordinator";
import { platformOf, useInstallPrompt } from "@/lib/ui/useInstallPrompt";

const loadSheet = () => import("@/components/install/AddToHomeSheet").then((mod) => mod.AddToHomeSheet);
const AddToHomeSheet = dynamic(loadSheet, { ssr: false });

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallContextValue {
  /** Null until the browser has said. */
  installed: boolean | null;
  place: InstallPlace | null;
  /** Null while it isn't known yet, so that nothing else takes its turn. */
  installDue: boolean | null;
  welcomeDue: boolean | null;
  /** Opened by the person, from Progress or Settings. */
  openGuide: () => void;
  /** Opened from the card on Today. */
  openOffer: () => void;
  seen: () => void;
  end: (entry: "auto" | "manual", dismissed: boolean) => void;
  welcomed: () => void;
}

const nothing = () => {};
const InstallContext = createContext<InstallContextValue>({ installed: null, place: null, installDue: null, welcomeDue: null, openGuide: nothing, openOffer: nothing, seen: nothing, end: nothing, welcomed: nothing });
export const useInstall = () => useContext(InstallContext);

const kindFor = (place: InstallPlace | null): GuideKind =>
  place === "iphone_safari" || place === "ipad" ? "steps" : place === "iphone_in_app" || place === "iphone_browser" ? "safari" : place === "android_in_app" ? "browser" : "menu";

/** Lives at the root because `beforeinstallprompt` fires once, soon after page load. */
export function InstallProvider({ children }: { children: ReactNode }) {
  const { today } = useApp();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [open, setOpen] = useState<{ entry: "auto" | "manual"; pathname: string } | null>(null);
  const { place, installed, pathname, workout, installDue, welcomeDue, seen, end, welcomed, markAdded } = useInstallPrompt(!!promptEvent);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setPromptEvent(null);
      setOpen(null);
      markAdded();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [markAdded]);

  // Fetched ahead, so that the guide also opens when the connection is gone by then.
  useEffect(() => (installed === false ? afterIdle(() => void loadSheet().catch(nothing)) : undefined), [installed]);

  const show = useCallback((entry: "auto" | "manual") => {
    takePromptSlot("install", today);
    if (entry === "manual") countA2hs("a2hs_shown", { platform: platformOf(place), entry });
    if (!promptEvent) return setOpen({ entry, pathname });
    // The browser's own question. It can be asked only once.
    setPromptEvent(null);
    void promptEvent.prompt().then(() => promptEvent.userChoice).then((choice) => end(entry, choice?.outcome === "dismissed"), () => end(entry, false));
  }, [end, pathname, place, promptEvent, today]);

  const entry = open?.entry ?? "manual";
  const onStep = useCallback((step: 1 | 2 | 3) => countA2hs("a2hs_steps_viewed", { platform: platformOf(place), entry, step }), [entry, place]);
  const close = (how: "dismissed" | "done") => {
    setOpen(null);
    end(entry, how === "dismissed");
    // The card that opened it may be gone by now.
    window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const heading = document.querySelector<HTMLElement>("h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
    }, 60);
  };

  const value = useMemo(() => ({ installed, place, installDue, welcomeDue, openGuide: () => show("manual"), openOffer: () => show("auto"), seen, end, welcomed }), [end, installDue, installed, place, seen, show, welcomeDue, welcomed]);
  // Going to another page or starting a workout closes it, which is no answer.
  const openNow = !!open && open.pathname === pathname && !workout && installed !== true;
  useEffect(() => { if (open && !openNow) setOpen(null); }, [open, openNow]);

  return (
    <InstallContext.Provider value={value}>
      {children}
      {openNow && <AddToHomeSheet kind={kindFor(place)} topShare={place === "ipad"} onClose={close} onStep={onStep} />}
    </InstallContext.Provider>
  );
}

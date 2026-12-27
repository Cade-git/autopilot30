"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { isStandaloneDisplay } from "@/lib/pwa";
import { InstallGuideModal } from "./InstallGuideModal";

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

interface InstallContextValue {
  installed: boolean;
  openGuide: () => void;
}

const InstallContext = createContext<InstallContextValue>({ installed: false, openGuide: () => {} });
export const useInstall = () => useContext(InstallContext);

/** Lives at the root because `beforeinstallprompt` fires once, soon after page load. */
export function InstallProvider({ children }: { children: ReactNode }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setOpen(false);
    };
    setInstalled(isStandaloneDisplay(
      window.matchMedia("(display-mode: standalone)").matches,
      (window.navigator as Navigator & { standalone?: boolean }).standalone,
    ));
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const value = useMemo(() => ({ installed, openGuide: () => setOpen(true) }), [installed]);

  return (
    <InstallContext.Provider value={value}>
      {children}
      {open && (
        <InstallGuideModal
          onClose={() => setOpen(false)}
          onInstall={
            promptEvent
              ? () => {
                  void promptEvent.prompt();
                  // The event can only be used once.
                  setPromptEvent(null);
                  setOpen(false);
                }
              : undefined
          }
        />
      )}
    </InstallContext.Provider>
  );
}

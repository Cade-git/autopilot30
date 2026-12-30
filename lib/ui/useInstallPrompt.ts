"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cycleStartDateOf } from "@/lib/cycle";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { currentDayNumber } from "@/lib/plan";
import { dayChecklist } from "@/lib/progress";
import { installPlace, isStandaloneDisplay, readInstallDismissed, type InstallPlace } from "@/lib/pwa";
import { useApp } from "@/lib/store";
import {
  A2HS_INSTALLED_KEY, A2HS_SESSION_KEY, A2HS_STATE_KEY, A2HS_WELCOME_KEY,
  expireOffer, offerDue, offerEnded, offerLimit, offerSeen, parseOffers,
} from "./a2hsState";
import { countA2hs, type A2hsPlatform } from "./a2hsEvents";
import { readNote, writeNote } from "./deviceStore";
import { useFinishSetupOpen, useWorkoutActive } from "./usePromptsDue";

/** Seconds the screen has to be quiet before the card or the welcome, and how long others wait for that. */
const SETTLED = 2, GIVE_UP = 6;

export const platformOf = (place: InstallPlace | null): A2hsPlatform | null =>
  place === "iphone_safari" ? "ios-safari" : place === "iphone_in_app" || place === "android_in_app" ? "in-app" : place === "android" ? "android-chrome" : null;

/** Something is being asked, typed or shown over the page. */
function busy(): boolean {
  if (document.visibilityState !== "visible" || !navigator.onLine) return true;
  if (document.querySelector("dialog[open], [aria-modal='true'], [data-asking], .update-banner")) return true;
  const at = document.activeElement;
  return at instanceof HTMLElement && at.matches("input:not([type=checkbox], [type=radio]), textarea, [contenteditable=true]");
}

const readOffers = () => parseOffers(readNote("localStorage", A2HS_STATE_KEY));
const readSession = () => readNote("sessionStorage", A2HS_SESSION_KEY);

function sessionId(): string {
  const known = readSession();
  if (known) return known;
  const id = Math.random().toString(36).slice(2, 12);
  writeNote("sessionStorage", A2HS_SESSION_KEY, id);
  return id;
}

/** What this device is, whether the card or the welcome is due, and what has been answered. Used once, by InstallProvider. */
export function useInstallPrompt(hasNativePrompt: boolean) {
  const app = useApp();
  const { state, today } = app;
  const pathname = usePathname() ?? "";
  const workout = useWorkoutActive();
  const finishSetup = useFinishSetupOpen();
  const [place, setPlace] = useState<InstallPlace | null>(null);
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);
  const [settled, setSettled] = useState<boolean | null>(null);

  useEffect(() => {
    setPlace(installPlace(navigator.userAgent, navigator.platform, navigator.maxTouchPoints));
    const display = window.matchMedia("(display-mode: standalone)");
    const look = () => setInstalled(isStandaloneDisplay(display.matches, (navigator as Navigator & { standalone?: boolean }).standalone));
    const other = (event: StorageEvent) => { if (event.key === null || event.key.startsWith("easylean:a2hs:")) setVersion((n) => n + 1); };
    look();
    display.addEventListener?.("change", look);
    window.addEventListener("pageshow", look);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("storage", other);
    return () => {
      display.removeEventListener?.("change", look);
      window.removeEventListener("pageshow", look);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("storage", other);
    };
  }, []);

  const limit = offerLimit(!!state?.settings.installBannerDismissed || (typeof window !== "undefined" && readInstallDismissed(window.localStorage)));
  const real = !!state?.profile && state.plan.length > 0 && !isDemo(state) && !isFilming(state) && !demoSessionActive() && !filmingSessionActive();
  /** Signed in, agreed, and looking at Today with nothing in the way. */
  const onToday = real && !!app.accountUser && app.checked && app.consented === true && pathname === "/today" && !workout && !finishSetup;
  const agreed = real && !!app.accountUser && app.consented === true;

  const firstDayDone = useMemo(() => {
    if (!state?.profile || !state.plan.length) return false;
    return currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, today) > 1 ||
      state.plan.some((day) => day.date <= today && dayChecklist(day, state.logs[day.date]).complete);
  }, [state, today]);

  const offered = useMemo(() => {
    // Read again when something was answered here or in another tab.
    void version;
    if (installed !== false || !platformOf(place) || (place === "android" && !hasNativePrompt)) return false;
    return !readNote("localStorage", A2HS_INSTALLED_KEY) && offerDue(readOffers(), readSession(), Date.now(), limit);
  }, [hasNativePrompt, installed, limit, place, version]);
  const welcoming = useMemo(() => {
    void version;
    return installed === true && !readNote("localStorage", A2HS_WELCOME_KEY);
  }, [installed, version]);

  const wanted = onToday && ((offered && firstDayDone) || welcoming);
  const pending = useRef(app.syncPending);
  useEffect(() => { pending.current = app.syncPending; }, [app.syncPending]);
  useEffect(() => {
    setSettled(null);
    if (!wanted) return;
    let quiet = 0, waited = 0;
    const timer = window.setInterval(() => {
      quiet = busy() || pending.current ? 0 : quiet + 1;
      waited += 1;
      if (quiet >= SETTLED) {
        setSettled(true);
        window.clearInterval(timer);
      } else if (waited >= GIVE_UP) setSettled(false); // Others may ask meanwhile. It keeps looking.
    }, 1000);
    return () => window.clearInterval(timer);
  }, [wanted]);

  const due = (mine: boolean): boolean | null => (installed === null || place === null ? null : !mine ? false : settled);

  /** The card is half on screen for a second. */
  const seen = useCallback(() => {
    const session = sessionId(), now = expireOffer(readOffers(), session, limit);
    if (now.active === session) return;
    writeNote("localStorage", A2HS_STATE_KEY, JSON.stringify(offerSeen(now, session, Date.now())));
    countA2hs("a2hs_shown", { platform: platformOf(place), entry: "auto" });
  }, [limit, place]);
  /** The offer has its answer. Opened by hand, there may be no offer to end. */
  const end = useCallback((entry: "auto" | "manual", dismissed: boolean) => {
    const session = sessionId(), now = expireOffer(readOffers(), session, limit);
    if (entry === "auto" || now.active === session) writeNote("localStorage", A2HS_STATE_KEY, JSON.stringify(offerEnded(now, session, Date.now(), limit, dismissed)));
    if (dismissed) countA2hs("a2hs_dismissed", { platform: platformOf(place), entry });
    setVersion((n) => n + 1);
  }, [limit, place]);
  const welcomed = useCallback(() => {
    writeNote("localStorage", A2HS_WELCOME_KEY, "1");
    setVersion((n) => n + 1);
  }, []);

  /** Once per device, the first time it runs from an icon or Android says it was added. */
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added && installed !== true) return;
    if (!agreed || readNote("localStorage", A2HS_INSTALLED_KEY)) return;
    writeNote("localStorage", A2HS_INSTALLED_KEY, String(Date.now()));
    countA2hs("installed", { platform: platformOf(place) });
    setVersion((n) => n + 1);
  }, [added, agreed, installed, place]);

  return {
    place, installed, onToday, pathname, workout,
    installDue: due(onToday && offered && firstDayDone),
    welcomeDue: due(onToday && welcoming),
    seen, end, welcomed, markAdded: useCallback(() => setAdded(true), []),
  };
}

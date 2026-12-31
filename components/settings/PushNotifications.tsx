"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { Button } from "@/components/ui/Button";
import { Collapse } from "@/components/ui/Collapse";
import { SwitchRow } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import {
  ALL_PREFERENCES,
  DEFAULT_PUSH_PREFERENCES,
  heldBack,
  isClockTime,
  mergePushPreferences,
  mustResend,
  normalizePushPreferences,
  pushSummary,
  readHeldPreferences,
  readLocalPushPreferences,
  readPushAnswer,
  writeHeldPreferences,
  writeLocalPushPreferences,
  writePushAnswer,
  type PushPreferences,
} from "@/lib/logic/pushSchedule";
import { isIosDevice, isStandaloneDisplay, readRemindersWanted, writeRemindersWanted } from "@/lib/pwa";
import { APP_NAME } from "@/lib/config";
import { useApp } from "@/lib/store";
import { HINT, MainPushChoices, PauseRow, PushRow, QuietHours, TimeRow } from "./PushChoices";
import { zoneLabel } from "./settingsView";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isIosSafariNotStandalone() {
  if (typeof window === "undefined") return false;
  return isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints) &&
    !isStandaloneDisplay(window.matchMedia("(display-mode: standalone)").matches, (navigator as Navigator & { standalone?: boolean }).standalone);
}

const canReceivePush = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

/** Whether this browser itself gets notifications. The saved choices belong to the account, on every device. */
async function deviceSubscribed(): Promise<boolean> {
  if (!canReceivePush() || Notification.permission !== "granted") return false;
  const registration = await navigator.serviceWorker.getRegistration();
  return !!(await registration?.pushManager.getSubscription());
}

function deviceTimeZone() {
  return typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";
}

/** The reminder choices and turning them on, for Settings and the question on Today. `daily`: the account's answer may be from earlier today. */
export function usePush({ daily = false }: { daily?: boolean } = {}) {
  const app = useApp();
  const toast = useToast();
  const localOnly = !app.accountEmail || demoSessionActive() || isDemo(app.state) || isFilming(app.state);
  const { accountUser: user, today } = app;
  const [prefs, setPrefs] = useState<PushPreferences>({
    ...DEFAULT_PUSH_PREFERENCES,
    enabled: false,
    timezone: deviceTimeZone(),
  });
  const [iosHint, setIosHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [canTest, setCanTest] = useState(false);
  /** Null until the account has answered. False: they never chose any reminders. */
  const [chosen, setChosen] = useState<boolean | null>(null);

  useEffect(() => {
    setIosHint(isIosSafariNotStandalone());
    const stored = readLocalPushPreferences();
    if (stored) setPrefs({ ...stored, timezone: deviceTimeZone() });
    void deviceSubscribed().then(setSubscribed, () => setSubscribed(false));
    if (localOnly) return;
    const answer = daily ? readPushAnswer(user, today) : null;
    // Something to send means asking now: a new time zone, choices the account doesn't have, or the ones from onboarding.
    const toSend = stored?.timezone !== deviceTimeZone() || readHeldPreferences().length > 0 || (answer === false && readRemindersWanted(window.localStorage));
    if (answer !== null && !toSend) {
      setChosen(answer);
      return;
    }
    void fetch("/api/push/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { preferences?: unknown; saved?: boolean; held?: string[]; canTest?: boolean } | null) => {
        setCanTest(json?.canTest === true);
        if (!json?.preferences) return;
        const local = readLocalPushPreferences();
        // Chosen here, but not saved by the account yet. What it can take now is sent again.
        const waiting = local ? readHeldPreferences() : [];
        const next = mergePushPreferences(local, { ...((json.preferences as object) ?? {}), timezone: deviceTimeZone() }, [...waiting, ...(json.held ?? [])]);
        writeLocalPushPreferences(next);
        setPrefs(next);
        setChosen(json.saved === true);
        if (user) writePushAnswer({ user, day: today, chosen: json.saved === true });
        // What they picked in onboarding, before there was an account. The app on their Home Screen starts without it.
        if (json.saved === false && readRemindersWanted(window.localStorage)) {
          void persist({ ...next, enabled: true }).then((saved) => saved && setChosen(true));
          return;
        }
        // After a trip, the server must learn the new time zone or every reminder comes at the old one's time.
        const moved = next.enabled && (json.preferences as { timezone?: string }).timezone !== next.timezone;
        if (mustResend({ saved: json.saved === true, moved, waiting, held: json.held ?? [] })) void persist(next);
      })
      .catch(() => {});
  }, [daily, localOnly, today, user]);

  /** Saves the choices on this device and on the account. False when the account did not take them. */
  async function persist(next: PushPreferences): Promise<boolean> {
    const saved = writeLocalPushPreferences({ ...next, timezone: next.timezone || deviceTimeZone() });
    setPrefs(saved);
    if (localOnly) return true;
    writePushAnswer(null);
    // Until the account says what it saved, all of it waits here.
    writeHeldPreferences(ALL_PREFERENCES);
    const answer = await fetch("/api/push/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    }).then((res) => (res.ok ? res.json() : null)).catch(() => null) as { held?: string[] } | null;
    if (answer) writeHeldPreferences(answer.held ?? []);
    return !!answer;
  }

  function persistTime(patch: Partial<PushPreferences>) {
    const next = { ...prefs, ...patch };
    const times = [next.morningTime, next.breakfastTime, next.lunchTime, next.dinnerTime, next.afternoonTime, next.hydrationTime, next.eveningTime, next.tonightTime, next.weekReadyTime];
    if (times.some((time) => !isClockTime(time))) return;
    void persist(next);
  }

  /** `only`: the reminders they asked for, when that isn't all of them. True once they are on. */
  async function enablePush(only: Partial<PushPreferences> = {}): Promise<boolean> {
    if (iosHint) return false;
    if (!canReceivePush()) {
      toast("This browser cannot receive push notifications.");
      return false;
    }
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key) {
      toast("Push keys are not configured yet.");
      return false;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast("Notifications stay off until you allow them.");
        return false;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      const json = sub.toJSON();
      const kept = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, userAgent: navigator.userAgent }),
      });
      if (!kept.ok) throw new Error("The device was not saved");
      const waiting = readHeldPreferences();
      if (!(await persist({ ...prefs, ...only, enabled: true, timezone: deviceTimeZone() }))) {
        // The account still has them off, so nothing would arrive. The switch goes back to what is true.
        writeLocalPushPreferences(prefs);
        writeHeldPreferences(waiting);
        setPrefs(prefs);
        throw new Error("The choices were not saved");
      }
      setSubscribed(true);
      setChosen(true);
      writeRemindersWanted(false, window.localStorage);
      toast("Push notifications are on.");
      return true;
    } catch {
      toast("Could not turn on push notifications.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { localOnly, prefs, chosen, iosHint, busy, setBusy, subscribed, canTest, persist, persistTime, enablePush };
}

export function PushNotifications() {
  const toast = useToast();
  const { prefs, iosHint, busy, setBusy, subscribed, canTest, persist, persistTime, enablePush } = usePush();
  const { openGuide } = useInstall();
  const { today } = useApp();
  const [more, setMore] = useState(false);

  async function sendTest() {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const json = await res.json().catch(() => ({})) as { message?: string; sent?: number };
      if (!res.ok) throw new Error("The test was not sent");
      toast(json.message ?? (json.sent ? "Test notification sent." : "No subscribed device yet. Turn notifications on first."));
    } catch {
      toast("Could not send a test notification.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-line">
      {iosHint && (
        <div className="bg-pale px-4 py-3">
          <p className="font-semibold text-link">On iPhone, reminders come from your Home Screen</p>
          <p className="mt-1 text-sm text-muted">Add {APP_NAME} there first, then switch them on in the app you open from that icon.</p>
          <Button size="md" variant="outline" className="mt-3" onClick={openGuide}>Show me how</Button>
        </div>
      )}
      <div className="px-4 py-2">
        <SwitchRow
          label="Push notifications"
          checked={subscribed && prefs.enabled}
          onChange={(enabled) => {
            // On an iPhone in Safari the switch cannot work yet, so it shows how to get there.
            if (enabled && iosHint) return openGuide();
            if (enabled && !subscribed) {
              void enablePush();
              return;
            }
            void persist({ ...prefs, enabled });
          }}
        />
        <p className={HINT}>{subscribed && prefs.enabled ? pushSummary(prefs) : `Off on this device, so nothing arrives here. Once it's on: ${pushSummary(prefs)}`}</p>
      </div>
      <MainPushChoices prefs={prefs} onChange={persistTime} />
      <QuietHours prefs={prefs} onChange={persistTime} />
      <PauseRow prefs={prefs} today={today} onChange={persistTime} />
      <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex min-h-12 w-full items-center justify-between px-4 text-left font-medium transition-colors duration-press active:bg-inset focus-visible:rounded-card focus-visible:outline-offset-[-3px]">
        More reminders <ChevronDown size={18} className={`text-muted transition-transform ${more ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <Collapse open={more}>
        <div className="divide-y divide-line">
          <PushRow label="Breakfast" hint="What's planned, off unless you want it" checked={prefs.breakfastReminder} onToggle={(breakfastReminder) => void persist({ ...prefs, breakfastReminder })}>
            <TimeRow value={prefs.breakfastTime} held={heldBack(prefs, prefs.breakfastTime)} onChange={(breakfastTime) => persistTime({ breakfastTime })} />
          </PushRow>
          <PushRow label="Lunch" hint="What's planned, off unless you want it" checked={prefs.lunchReminder} onToggle={(lunchReminder) => void persist({ ...prefs, lunchReminder })}>
            <TimeRow value={prefs.lunchTime} held={heldBack(prefs, prefs.lunchTime)} onChange={(lunchTime) => persistTime({ lunchTime })} />
          </PushRow>
          <PushRow label="Evening check-in" hint="Mark off the day, and weigh in if you like" checked={prefs.eveningNudge} onToggle={(eveningNudge) => void persist({ ...prefs, eveningNudge })}>
            <TimeRow value={prefs.eveningTime} held={heldBack(prefs, prefs.eveningTime)} onChange={(eveningTime) => persistTime({ eveningTime })} />
          </PushRow>
          <PushRow label="Afternoon step & water check-in" hint="A quick look at steps and water" checked={prefs.afternoonCheckin} onToggle={(afternoonCheckin) => void persist({ ...prefs, afternoonCheckin })}>
            <TimeRow value={prefs.afternoonTime} held={heldBack(prefs, prefs.afternoonTime)} onChange={(afternoonTime) => persistTime({ afternoonTime })} />
          </PushRow>
          <PushRow label="Afternoon hydration nudge" hint="A glass of water, if you want it" checked={prefs.hydrationNudge} onToggle={(hydrationNudge) => void persist({ ...prefs, hydrationNudge })}>
            <TimeRow value={prefs.hydrationTime} held={heldBack(prefs, prefs.hydrationTime)} onChange={(hydrationTime) => persistTime({ hydrationTime })} />
          </PushRow>
        </div>
      </Collapse>
      <div className="space-y-3 px-4 py-3">
        <p className="text-xs text-muted">Times use {zoneLabel(prefs.timezone)}.</p>
        {/* Turning them on is the switch at the top: one control for one job. A test only makes sense once this device gets them. */}
        {subscribed && canTest && <Button variant="outline" disabled={busy} onClick={() => void sendTest()}>Send test reminder</Button>}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SwitchRow } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import {
  DEFAULT_PUSH_PREFERENCES,
  isClockTime,
  mergePushPreferences,
  normalizePushPreferences,
  readLocalPushPreferences,
  writeLocalPushPreferences,
  type PushPreferences,
} from "@/lib/logic/pushSchedule";
import { useApp } from "@/lib/store";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isIosSafariNotStandalone() {
  if (typeof window === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
  return ios && !standalone;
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

/** The reminder choices and turning them on, for Settings and the question on Today. */
export function usePush() {
  const app = useApp();
  const toast = useToast();
  const localOnly = !app.accountEmail || demoSessionActive() || isDemo(app.state) || isFilming(app.state);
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
    void fetch("/api/push/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { preferences?: unknown; saved?: boolean; canTest?: boolean } | null) => {
        setCanTest(json?.canTest === true);
        if (!json?.preferences) return;
        const local = readLocalPushPreferences();
        const next = mergePushPreferences(local, { ...((json.preferences as object) ?? {}), timezone: deviceTimeZone() });
        writeLocalPushPreferences(next);
        setPrefs(next);
        setChosen(json.saved === true);
        // After a trip, the server must learn the new time zone or every reminder comes at the old one's time.
        if (json.saved && next.enabled && (json.preferences as { timezone?: string }).timezone !== next.timezone) void persist(next);
      })
      .catch(() => {});
  }, [localOnly]);

  async function persist(next: PushPreferences) {
    const saved = writeLocalPushPreferences({ ...next, timezone: next.timezone || deviceTimeZone() });
    setPrefs(saved);
    if (localOnly) return;
    await fetch("/api/push/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    }).catch(() => {});
  }

  function persistTime(patch: Partial<PushPreferences>) {
    const next = { ...prefs, ...patch };
    const times = [next.morningTime, next.breakfastTime, next.lunchTime, next.dinnerTime, next.afternoonTime, next.hydrationTime, next.eveningTime, next.weeklyGroceryTime];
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
      setSubscribed(true);
      await persist({ ...prefs, ...only, enabled: true, timezone: deviceTimeZone() });
      setChosen(true);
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

  async function sendTest() {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const json = await res.json().catch(() => ({})) as { message?: string; sent?: number };
      toast(json.message ?? (json.sent ? "Test notification sent." : "No subscribed device yet. Turn notifications on first."));
    } catch {
      toast("Could not send a test notification.");
    } finally {
      setBusy(false);
    }
  }

  const timeClass = "min-h-11 max-w-[9.75rem] rounded-control border border-line bg-surface px-3 text-[16px]";

  return (
    <div className="space-y-3">
      {iosHint && (
        <Card className="rounded-[22px] bg-pale">
          <p className="font-semibold text-link">Add to Home Screen for iPhone notifications</p>
          <p className="mt-1 text-sm text-muted">On iPhone, add EasyLean to your Home Screen to get notifications. Tap Share, then Add to Home Screen, and open the app from that icon.</p>
        </Card>
      )}
      <Card className="divide-y divide-line overflow-hidden rounded-[22px] p-0">
        <div className="px-4 py-2">
          <SwitchRow
            label="Push notifications"
            checked={subscribed && prefs.enabled}
            onChange={(enabled) => {
              if (enabled && !subscribed) {
                void enablePush();
                return;
              }
              void persist({ ...prefs, enabled });
            }}
          />
        </div>
        <PrefRow label="Morning plan summary" hint="Today's meals, calories, and step target" checked={prefs.morningSummary} time={prefs.morningTime} onToggle={(morningSummary) => void persist({ ...prefs, morningSummary })} onTime={(morningTime) => persistTime({ morningTime })} timeClass={timeClass} />
        <div className="px-4 py-2">
          <SwitchRow label="Meal reminders" checked={prefs.mealReminders} onChange={(mealReminders) => void persist({ ...prefs, mealReminders })} />
          <p className="pb-1 text-xs text-muted">Breakfast, lunch, and dinner</p>
          <TimeRow label="Breakfast" value={prefs.breakfastTime} onChange={(breakfastTime) => persistTime({ breakfastTime })} timeClass={timeClass} />
          <TimeRow label="Lunch" value={prefs.lunchTime} onChange={(lunchTime) => persistTime({ lunchTime })} timeClass={timeClass} />
          <TimeRow label="Dinner" value={prefs.dinnerTime} onChange={(dinnerTime) => persistTime({ dinnerTime })} timeClass={timeClass} />
        </div>
        <PrefRow label="Afternoon step & water check-in" hint="Steps and water before the day gets away" checked={prefs.afternoonCheckin} time={prefs.afternoonTime} onToggle={(afternoonCheckin) => void persist({ ...prefs, afternoonCheckin })} onTime={(afternoonTime) => persistTime({ afternoonTime })} timeClass={timeClass} />
        <PrefRow label="Afternoon hydration nudge" hint="Optional. Off by default. Quiet hours 9 pm–7 am stay silent." checked={prefs.hydrationNudge} time={prefs.hydrationTime} onToggle={(hydrationNudge) => void persist({ ...prefs, hydrationNudge })} onTime={(hydrationTime) => persistTime({ hydrationTime })} timeClass={timeClass} />
        <PrefRow label="Evening weigh-in / streak / bonus workout" hint="Log weight and keep the streak" checked={prefs.eveningNudge} time={prefs.eveningTime} onToggle={(eveningNudge) => void persist({ ...prefs, eveningNudge })} onTime={(eveningTime) => persistTime({ eveningTime })} timeClass={timeClass} />
        <PrefRow label="Weekly grocery list ready" hint="Sunday reminder to shop the week" checked={prefs.weeklyGrocery} time={prefs.weeklyGroceryTime} onToggle={(weeklyGrocery) => void persist({ ...prefs, weeklyGrocery })} onTime={(weeklyGroceryTime) => persistTime({ weeklyGroceryTime })} timeClass={timeClass} />
        <div className="px-4 py-2">
          <SwitchRow label="Use it soon" checked={prefs.useSoon} onChange={(useSoon) => void persist({ ...prefs, useSoon })} />
          <p className="pb-1 text-xs text-muted">Once a day at most, with a meal idea for food you already bought</p>
        </div>
      </Card>
      <p className="px-1 text-xs text-muted">Times use {prefs.timezone}.</p>
      {!iosHint && !subscribed && <Button disabled={busy} onClick={() => void enablePush()}>Turn on push notifications</Button>}
      {canTest && <Button variant="outline" disabled={busy} onClick={() => void sendTest()}>Send test reminder</Button>}
    </div>
  );
}

function PrefRow({
  label, hint, checked, time, onToggle, onTime, timeClass,
}: {
  label: string; hint: string; checked: boolean; time: string; onToggle: (on: boolean) => void; onTime: (time: string) => void; timeClass: string;
}) {
  return (
    <div className="px-4 py-2">
      <SwitchRow label={label} checked={checked} onChange={onToggle} />
      <p className="pb-1 text-xs text-muted">{hint}</p>
      <TimeRow label="Preferred time" value={time} onChange={onTime} timeClass={timeClass} />
    </div>
  );
}

function TimeRow({ label, value, onChange, timeClass }: { label: string; value: string; onChange: (time: string) => void; timeClass: string }) {
  return (
    <label className="mb-2 flex min-h-11 items-center justify-between gap-3 text-sm">
      {label}
      <input
        type="time"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onChange(e.target.value)}
        className={timeClass}
      />
    </label>
  );
}

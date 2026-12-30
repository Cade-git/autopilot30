"use client";

import { Bell, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { usePush } from "@/components/settings/PushNotifications";
import { Button } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/config";
import { pushSummary } from "@/lib/logic/pushSchedule";
import { isIosDevice, readInstallDismissed, readRemindersAsked, readRemindersWanted, sawReminderPicks, writeInstallDismissed, writeRemindersAsked } from "@/lib/pwa";

/**
 * One small ask at a time, once each. On an iPhone, after the first day: the Home Screen, because reminders only work
 * from there. Everywhere else: the reminders they picked, or the offer of some after the first day.
 */
export function NextStepCard({ firstDayDone, onInstallDismissed }: { firstDayDone: boolean; onInstallDismissed: () => void }) {
  const { localOnly, chosen, prefs, iosHint, busy, subscribed, enablePush } = usePush();
  const { installed, openGuide } = useInstall();
  const [device, setDevice] = useState<{ ios: boolean; asked: boolean; wanted: boolean; picks: boolean; installDismissed: boolean } | null>(null);
  useEffect(() => {
    const store = window.localStorage;
    setDevice({
      ios: isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
      asked: readRemindersAsked(store), wanted: readRemindersWanted(store), picks: sawReminderPicks(store), installDismissed: readInstallDismissed(store),
    });
  }, []);
  if (!device) return null;

  if (iosHint || (device.ios && !installed)) {
    if (!firstDayDone || device.installDismissed) return null;
    const dismiss = () => {
      writeInstallDismissed(window.localStorage);
      setDevice({ ...device, installDismissed: true });
      onInstallDismissed();
    };
    return (
      <Ask
        icon={<Smartphone size={22} aria-hidden />}
        title={`Put ${APP_NAME} on your Home Screen`}
        body="It opens in one tap, and it's how an iPhone can remind you what's for dinner. Three quick steps."
        yes="Show me how"
        onYes={openGuide}
        onNo={dismiss}
      />
    );
  }

  const possible = !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && "Notification" in window && "PushManager" in window && Notification.permission !== "denied";
  const turnedOff = chosen === true && !prefs.enabled;
  const picked = device.wanted || chosen === true;
  if (localOnly || chosen === null || device.asked || turnedOff || !possible || (subscribed && prefs.enabled) || !(picked || firstDayDone || !device.picks)) return null;
  const answered = () => {
    writeRemindersAsked(window.localStorage);
    setDevice({ ...device, asked: true });
  };
  return (
    <Ask
      icon={<Bell size={22} aria-hidden />}
      title={picked ? "Turn on the reminders you picked" : "Want to know what's for dinner before you're hungry?"}
      body={pushSummary(prefs)}
      yes="Turn on"
      more={<Link href="/settings#reminders" className="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-action">Choose which and when</Link>}
      busy={busy}
      // A refusal in the browser's own question is an answer too. Only a failure may be tried again.
      onYes={async () => { if ((await enablePush()) || Notification.permission === "denied") answered(); }}
      onNo={answered}
    />
  );
}

function Ask({ icon, title, body, yes, more, busy = false, onYes, onNo }: { icon: ReactNode; title: string; body: string; yes: string; more?: ReactNode; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <section aria-label={title} className="surface-card animate-fade rounded-card p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-action">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{title}</p>
          <p className="mt-1 text-sm text-muted">{body}</p>
        </div>
        <button type="button" onClick={onNo} aria-label="Not now" className="-mr-3 -mt-3 grid size-11 shrink-0 place-items-center text-muted"><X size={18} aria-hidden /></button>
      </div>
      <Button size="md" className="mt-3 w-full" disabled={busy} onClick={onYes}>{yes}</Button>
      {more}
    </section>
  );
}

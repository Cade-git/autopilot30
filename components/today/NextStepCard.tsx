"use client";

import { Bell, CalendarDays, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { usePush } from "@/components/settings/PushNotifications";
import { APP_NAME } from "@/lib/config";
import { isIosDevice, readRemindersAsked, readRemindersWanted, sawReminderPicks, writeInstallDismissed, writeRemindersAsked } from "@/lib/pwa";
import { useApp } from "@/lib/store";
import { claimPrompt } from "@/lib/ui/promptCoordinator";
import { useInstallDue, useReviewDue } from "@/lib/ui/usePromptsDue";
import { readWeekCard, weekCardDue, writeWeekCard } from "@/lib/ui/weekCard";

/**
 * One small ask at a time, and at most one a day (lib/ui/promptCoordinator.ts): the Home Screen after the first day, or
 * the reminders they picked, or the offer of some. On an iPhone reminders only work from the Home Screen.
 * On the day of the week they chose, and with nothing to ask, it offers the week ahead: most people never get the push.
 */
export function NextStepCard({ firstDayDone, onSeeWeek }: { firstDayDone: boolean; /** Undefined when there are no days ahead to show. */ onSeeWeek: (() => void) | undefined }) {
  const app = useApp();
  const { localOnly, chosen, prefs, iosHint, busy, subscribed, enablePush } = usePush({ daily: true });
  const { openGuide } = useInstall();
  const install = useInstallDue();
  const { due: review } = useReviewDue();
  const [device, setDevice] = useState<{ ios: boolean; asked: boolean; wanted: boolean; picks: boolean } | null>(null);
  const [shown, setShown] = useState<"install" | "reminders" | "week" | null>(null);
  /** The day this week's card was answered. */
  const [weekSeen, setWeekSeen] = useState<string | null>(null);
  useEffect(() => {
    const store = window.localStorage;
    setWeekSeen(readWeekCard());
    setDevice({
      ios: isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
      asked: readRemindersAsked(store), wanted: readRemindersWanted(store), picks: sawReminderPicks(store),
    });
  }, []);

  const picked = !!device?.wanted || chosen === true;
  const canAsk = !!device && !localOnly && !iosHint && !device.asked && !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && "Notification" in window && "PushManager" in window && Notification.permission !== "denied";
  /** Until the account has answered, a due review isn't known, nor what they chose. */
  const waiting = !app.checked || !device || install === null || (canAsk && chosen === null);
  const turnedOff = chosen === true && !prefs.enabled;
  const reminders = canAsk && chosen !== null && !turnedOff && !(subscribed && prefs.enabled) && (picked || firstDayDone || !device.picks);

  // Switched off under Reminders, it stays away here too.
  const week = !!onSeeWeek && prefs.weekReady && weekCardDue(app.today, prefs.weekReadyDay, weekSeen);

  useEffect(() => {
    if (waiting) return;
    const due = { install: !!install, reminders, review, week };
    setShown(install && claimPrompt("install", app.today, due) ? "install" : reminders && claimPrompt("reminders", app.today, due) ? "reminders" : week && claimPrompt("week", app.today, due) ? "week" : null);
  }, [app.today, install, reminders, review, waiting, week]);

  if (shown === "install" && install) {
    return (
      <Ask
        icon={<Smartphone size={20} aria-hidden />}
        title={device?.ios ? `Put ${APP_NAME} on your Home Screen` : `Add ${APP_NAME} to your home screen`}
        body={device?.ios ? "It opens in one tap, and it's how an iPhone can remind you what's for dinner." : "It opens in one tap, like any other app."}
        yes="Show me how"
        onYes={openGuide}
        onNo={() => {
          writeInstallDismissed(window.localStorage);
          app.updateSettings({ installBannerDismissed: true });
        }}
      />
    );
  }
  if (shown === "week" && week) {
    const seen = () => {
      writeWeekCard(app.today);
      setWeekSeen(app.today);
    };
    // The words of the push it stands in for (weekReadyMessage in lib/logic/pushSchedule.ts).
    return <Ask icon={<CalendarDays size={20} aria-hidden />} title="Your week is ready" body="So is your grocery list." yes="See the week" onYes={() => { seen(); onSeeWeek?.(); }} onNo={seen} />;
  }
  if (shown !== "reminders" || !reminders) return null;
  const answered = () => {
    writeRemindersAsked(window.localStorage);
    setDevice((now) => now && { ...now, asked: true });
  };
  return (
    <Ask
      icon={<Bell size={20} aria-hidden />}
      title={picked ? "Turn on the reminders you picked" : "Want to know what's for dinner before you're hungry?"}
      body="One a day at most, plus your week."
      yes="Turn on"
      more={<Link href="/settings#reminders" className={textButton}>Choose which</Link>}
      busy={busy}
      // A refusal in the browser's own question is an answer too. Only a failure may be tried again.
      onYes={async () => { if ((await enablePush()) || Notification.permission === "denied") answered(); }}
      onNo={answered}
    />
  );
}

/** Text only: Mark Eaten stays the one filled button on the page. */
const textButton = "inline-flex min-h-11 items-center text-[15px] font-semibold text-action disabled:opacity-50";

function Ask({ icon, title, body, yes, more, busy = false, onYes, onNo }: { icon: ReactNode; title: string; body: string; yes: string; more?: ReactNode; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <section aria-label={title} className="surface-card animate-fade flex items-start gap-3 rounded-card py-3 pl-4 pr-1 min-[360px]:pl-5">
      <span className="mt-0.5 shrink-0 text-action">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-body-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-caption text-muted">{body}</p>
        <div className="-mb-2 flex flex-wrap gap-x-5">
          <button type="button" className={textButton} disabled={busy} onClick={onYes}>{yes}</button>
          {more}
        </div>
      </div>
      <button type="button" onClick={onNo} aria-label="Not now" className="-mt-2 grid size-11 shrink-0 place-items-center text-muted"><X size={18} aria-hidden /></button>
    </section>
  );
}

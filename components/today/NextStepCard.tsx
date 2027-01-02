"use client";

import { Bell, CalendarDays, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { usePush } from "@/components/settings/PushNotifications";
import { APP_NAME } from "@/lib/config";
import { readRemindersAsked, readRemindersWanted, sawReminderPicks, writeRemindersAsked } from "@/lib/pwa";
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
  const install = useInstallDue();
  const { due: review } = useReviewDue();
  const [device, setDevice] = useState<{ asked: boolean; wanted: boolean; picks: boolean } | null>(null);
  const [shown, setShown] = useState<"install" | "reminders" | "week" | null>(null);
  /** The day this week's card was answered. */
  const [weekSeen, setWeekSeen] = useState<string | null>(null);
  useEffect(() => {
    const store = window.localStorage;
    setWeekSeen(readWeekCard());
    setDevice({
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

  if (shown === "install" && install) return <InstallCard />;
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

/** The one offer of the Home Screen. It counts as seen once half of it was on screen for a second. */
function InstallCard() {
  const { place, native, openGuide, warmGuide, cardSeen, closeCard } = useInstall();
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.intersectionRatio >= 0.5) timer = window.setTimeout(cardSeen, 1000);
    }, { threshold: 0.5 });
    observer.observe(card.current);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [cardSeen]);

  const elsewhere = place === "ios_in_app" ? "Safari" : place === "android_in_app" ? "your browser" : null;
  return (
    <Ask
      boxRef={card}
      icon={<Smartphone size={20} aria-hidden />}
      title={elsewhere ? `Open in ${elsewhere}` : `Keep ${APP_NAME} close`}
      body={elsewhere ? `Open ${APP_NAME} in ${elsewhere} to add it to your Home Screen.` : "Add it to your Home Screen and open your plan in one tap."}
      yes={native ? "Install" : "Show me how"}
      yesLabel={native ? `Install ${APP_NAME}` : `Show me how to add ${APP_NAME} to your Home Screen`}
      noLabel="Dismiss Home Screen suggestion"
      onReach={warmGuide}
      onYes={() => openGuide("card")}
      onNo={closeCard}
    />
  );
}

/** Text only: Mark Eaten stays the one filled button on the page. */
const textButton = "inline-flex min-h-11 items-center text-[15px] font-semibold text-action disabled:opacity-50";

interface AskProps {
  icon: ReactNode; title: string; body: string; yes: string; more?: ReactNode; busy?: boolean; onYes: () => void; onNo: () => void;
  /** What a screen reader says when the word on the button is not enough. */
  yesLabel?: string; noLabel?: string;
  /** The finger is on its way to "yes". */
  onReach?: () => void;
  boxRef?: Ref<HTMLElement>;
}

function Ask({ icon, title, body, yes, more, busy = false, onYes, onNo, yesLabel, noLabel = "Not now", onReach, boxRef }: AskProps) {
  return (
    <section ref={boxRef} aria-label={title} className="surface-card animate-fade flex items-start gap-3 rounded-card py-3 pl-4 pr-1 min-[360px]:pl-5">
      <span className="mt-0.5 shrink-0 text-action">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-body-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-caption text-muted">{body}</p>
        <div className="-mb-2 flex flex-wrap gap-x-5">
          <button type="button" className={textButton} disabled={busy} aria-label={yesLabel} onPointerDown={onReach} onClick={onYes}>{yes}</button>
          {more}
        </div>
      </div>
      <button type="button" onClick={onNo} aria-label={noLabel} className="-mt-2 grid size-11 shrink-0 place-items-center text-muted"><X size={18} aria-hidden /></button>
    </section>
  );
}

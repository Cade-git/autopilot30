"use client";

import { useInstall } from "@/components/pwa/InstallProvider";
import { usePush } from "@/components/settings/PushNotifications";
import { Button } from "@/components/ui/Button";

/** They said yes to the morning meals and to nothing else. The other reminders are in Settings. */
const MORNING_ONLY = { morningSummary: true, mealReminders: false, afternoonCheckin: false, hydrationNudge: false, eveningNudge: false, weeklyGrocery: false, useSoon: false };

/** Asked once on a device, under the first finished day. */
export function ReminderOffer({ onAnswered }: { onAnswered: () => void }) {
  const { localOnly, chosen, prefs, iosHint, busy, subscribed, enablePush } = usePush();
  const { openGuide } = useInstall();
  // An iPhone only gets notifications in the installed app, so there the offer is how to install it.
  const possible = !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && (iosHint || ("Notification" in window && "PushManager" in window && Notification.permission !== "denied"));
  const turnedOff = chosen === true && !prefs.enabled;
  if (localOnly || chosen === null || turnedOff || !possible || (subscribed && prefs.enabled)) return null;

  async function turnOn() {
    if (iosHint) {
      openGuide();
      return onAnswered();
    }
    // A refusal in the browser's own question is an answer too. Only a failure may be tried again.
    if ((await enablePush(chosen ? {} : MORNING_ONLY)) || Notification.permission === "denied") onAnswered();
  }

  return (
    <div className="mt-3 border-t border-line pt-3">
      <p className="text-[15px] font-semibold text-ink">Want tomorrow&apos;s meals each morning?</p>
      <div className="mt-2 flex gap-2">
        <Button size="md" className="flex-1" disabled={busy} onClick={() => void turnOn()}>Turn on</Button>
        <Button size="md" variant="neutral" className="flex-1" disabled={busy} onClick={onAnswered}>Not now</Button>
      </div>
    </div>
  );
}

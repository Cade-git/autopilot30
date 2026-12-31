"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SwitchRow } from "@/components/ui/Switch";
import { APP_NAME } from "@/lib/config";
import { DEFAULT_PUSH_PREFERENCES, isClockTime, readLocalPushPreferences, writeLocalPushPreferences, type PushPreferences } from "@/lib/logic/pushSchedule";
import { isIosDevice, isStandaloneDisplay, readRemindersWanted, writeRemindersWanted } from "@/lib/pwa";

/**
 * Whether they'd like reminders, asked once at the end of the quiz: one switch. Saying yes keeps the usual times, which
 * Settings can change. Kept on the device until there is an account. The phone's own question comes later, on Today.
 * Off until they say yes.
 */
export function ReminderPicks() {
  const [wanted, setWanted] = useState(false);
  const [prefs, setPrefs] = useState<PushPreferences>(DEFAULT_PUSH_PREFERENCES);
  const [iphone, setIphone] = useState(false);
  useEffect(() => {
    const already = readRemindersWanted(window.localStorage);
    setWanted(already);
    writeRemindersWanted(already, window.localStorage);
    setPrefs(readLocalPushPreferences() ?? DEFAULT_PUSH_PREFERENCES);
    setIphone(isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints) &&
      !isStandaloneDisplay(window.matchMedia("(display-mode: standalone)").matches, (navigator as Navigator & { standalone?: boolean }).standalone));
  }, []);

  function change(patch: Partial<PushPreferences>) {
    const next = { ...prefs, ...patch, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    if (![next.tonightTime, next.weekReadyTime, next.morningTime].every(isClockTime)) return;
    setPrefs(writeLocalPushPreferences(next));
  }

  return (
    <Card className="mt-6 !p-0">
      <div className="px-4 py-3">
        <SwitchRow
          label="Remind me what's for dinner"
          checked={wanted}
          onChange={(on) => {
            setWanted(on);
            writeRemindersWanted(on, window.localStorage);
            change({ enabled: true });
          }}
        />
        <p className="text-sm text-muted">One a day at most, plus your week on Sunday, and nothing to log. Change it anytime in Settings.</p>
        {wanted && iphone && <p className="mt-2 text-sm text-link">On iPhone, reminders start once {APP_NAME} is on your Home Screen. We&apos;ll show you how after your first day.</p>}
      </div>
    </Card>
  );
}

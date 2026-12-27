"use client";

import { useEffect, useRef } from "react";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { registerPushDevice } from "@/lib/push";
import { useApp } from "@/lib/store";

/** Draws nothing. Keeps reminders on this person's local time when they travel, and this device signed up for them. */
export function ReminderUpkeep() {
  const { state, checked, accountUser, updateReminders } = useApp();
  const registered = useRef<string | null>(null);
  const reminders = state?.settings.reminders;
  const on = checked && !!accountUser && !!reminders?.enabled && !isDemo(state) && !isFilming(state) && !demoSessionActive();

  useEffect(() => {
    if (!on || !reminders) return;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone && reminders.timezone !== timezone) updateReminders({ ...reminders, timezone });
  }, [on, reminders, updateReminders]);

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!on || !key || registered.current === accountUser) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || !("PushManager" in window)) return;
    registered.current = accountUser;
    registerPushDevice(key).catch(() => {}); // tried again next time the app opens
  }, [on, accountUser]);
  return null;
}

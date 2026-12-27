"use client";

import { PushNotifications } from "@/components/settings/PushNotifications";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";

export default function RemindersPage() {
  return (
    <SettingsSubpage title="Reminders">
      {() => <PushNotifications />}
    </SettingsSubpage>
  );
}

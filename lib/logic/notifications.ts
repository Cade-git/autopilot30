export const NOTIFICATION_KEYS = [
  "morningPlan",
  "mealReminders",
  "afternoonCheckIn",
  "eveningWeighIn",
  "weeklyGrocery",
] as const;

export type NotificationKey = (typeof NOTIFICATION_KEYS)[number];

export interface NotificationPref {
  enabled: boolean;
  time: string; // HH:MM 24h
}

export type NotificationPrefs = Record<NotificationKey, NotificationPref>;

export const NOTIFICATION_LABELS: Record<NotificationKey, { title: string; hint: string }> = {
  morningPlan: { title: "Morning plan summary", hint: "Today's meals, calories, and step target" },
  mealReminders: { title: "Meal reminders", hint: "A nudge when a planned meal is still open" },
  afternoonCheckIn: { title: "Afternoon step & water check-in", hint: "Steps and water before the day gets away" },
  eveningWeighIn: { title: "Evening weigh-in / streak nudge", hint: "Log weight and keep the streak" },
  weeklyGrocery: { title: "Weekly grocery reminder", hint: "Shop the week before it starts" },
};

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  morningPlan: { enabled: true, time: "07:30" },
  mealReminders: { enabled: true, time: "12:00" },
  afternoonCheckIn: { enabled: true, time: "15:30" },
  eveningWeighIn: { enabled: true, time: "20:00" },
  weeklyGrocery: { enabled: true, time: "10:00" },
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isNotificationTime(v: unknown): v is string {
  return typeof v === "string" && TIME.test(v);
}

export function normalizeNotifications(v: unknown): NotificationPrefs {
  const src = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  const out = { ...DEFAULT_NOTIFICATIONS };
  for (const key of NOTIFICATION_KEYS) {
    const row = src[key];
    if (typeof row !== "object" || row === null) continue;
    const pref = row as { enabled?: unknown; time?: unknown };
    out[key] = {
      enabled: typeof pref.enabled === "boolean" ? pref.enabled : DEFAULT_NOTIFICATIONS[key].enabled,
      time: isNotificationTime(pref.time) ? pref.time : DEFAULT_NOTIFICATIONS[key].time,
    };
  }
  return out;
}

export function isNotificationPrefs(v: unknown): boolean {
  if (v === undefined) return true;
  if (typeof v !== "object" || v === null) return false;
  const src = v as Record<string, unknown>;
  return NOTIFICATION_KEYS.every((key) => {
    const row = src[key];
    if (row === undefined) return true;
    if (typeof row !== "object" || row === null) return false;
    const pref = row as { enabled?: unknown; time?: unknown };
    return (pref.enabled === undefined || typeof pref.enabled === "boolean") && (pref.time === undefined || isNotificationTime(pref.time));
  });
}

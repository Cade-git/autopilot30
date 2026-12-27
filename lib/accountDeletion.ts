/** Codes stored on public.account_deletion_events.reason. Invalid values become null. */
export const ACCOUNT_DELETION_REASONS = [
  "too_expensive",
  "reached_goal",
  "meals_didnt_fit",
  "too_many_steps_or_notifications",
  "just_trying",
  "other",
] as const;

export type AccountDeletionReason = (typeof ACCOUNT_DELETION_REASONS)[number];

/** Labels for the later Settings delete flow. Phase 1 stores the codes only. */
export const ACCOUNT_DELETION_REASON_LABELS: Record<AccountDeletionReason, string> = {
  too_expensive: "Too expensive",
  reached_goal: "Reached my goal",
  meals_didnt_fit: "Meals didn't fit me",
  too_many_steps_or_notifications: "Too many steps or notifications",
  just_trying: "Just trying it out",
  other: "Other",
};

export function readDeletionReason(value: unknown): AccountDeletionReason | null {
  return typeof value === "string" && (ACCOUNT_DELETION_REASONS as readonly string[]).includes(value)
    ? (value as AccountDeletionReason)
    : null;
}

/**
 * Every user-owned table from migrations 001–007. Favorites, food prefs, water, and workouts
 * live on profiles / daily_logs. public.attempts is a server rate-limit table, not a user table.
 * public.account_deletion_events is anonymous and is kept.
 */
export const USER_OWNED_TABLES = [
  "app_reviews",
  "notification_sends",
  "notification_preferences",
  "push_subscriptions",
  "custom_recipes",
  "grocery_checks",
  "daily_logs",
  "subscriptions",
  "profiles",
] as const;

export type UserOwnedTable = (typeof USER_OWNED_TABLES)[number];

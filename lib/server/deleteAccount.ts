import { daysBetween, todayKey } from "../dates";
import { isPaywallEnabled } from "../flags";
import { readDeletionReason, USER_OWNED_TABLES } from "../accountDeletion";
import type { AccountDeletionReason } from "../accountDeletion";
import type { Account } from "./account";
import { isPaid } from "./access";
import { asServer } from "./supabase";
import { subscriptionId } from "./stripe";

const ENDED = new Set(["canceled", "incomplete_expired"]);

/** Running Stripe subscription that must be cancelled before the account can be deleted. */
export function hasActiveStripeSubscription(account: Account): boolean {
  if (isPaid(account)) return true;
  if (!account.status || ENDED.has(account.status)) return !!subscriptionId(account) && account.status !== "canceled" && account.status !== "incomplete_expired";
  return true;
}

/** Plan day from profiles.start_date, or null when the person never started a plan. */
export function planDayFromStart(startDate: string | null | undefined, today = todayKey()): number | null {
  if (!startDate) return null;
  const key = startDate.slice(0, 10);
  if (!/^20\d\d-\d\d-\d\d$/.test(key)) return null;
  const day = daysBetween(key, today) + 1;
  return Number.isFinite(day) ? day : null;
}

/**
 * Records an anonymous leaving reason, deletes every user-owned app row, then the auth user.
 * Stripe customers, invoices, and payment records are left alone.
 */
export async function deleteOwnedAccount(userId: string, reason: unknown): Promise<void> {
  const admin = asServer();
  const storedReason: AccountDeletionReason | null = readDeletionReason(reason);

  const { data: profile, error: profileError } = await admin.from("profiles").select("start_date").eq("user_id", userId).maybeSingle();
  if (profileError) throw new Error("Could not read the profile before deleting the account");

  const { error: eventError } = await admin.from("account_deletion_events").insert({
    reason: storedReason,
    plan_day: planDayFromStart(profile?.start_date ?? null),
  });
  if (eventError) throw new Error("Could not store the deletion event");

  for (const table of USER_OWNED_TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", userId);
    if (error) throw new Error(`Could not delete ${table}`);
  }

  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError && authError.status !== 404) throw new Error("Supabase could not delete the account");
}

/** Paywall-on delete is blocked while Stripe still has a running subscription. */
export function deletionBlockedBySubscription(account: Account): boolean {
  return isPaywallEnabled() && hasActiveStripeSubscription(account);
}

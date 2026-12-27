import { sendNotification, setVapidDetails } from "web-push";
import { isPushAddress } from "./pushHosts";
import { asServer } from "./supabase";

export interface StoredPush {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

export function vapidReady(): boolean {
  return !!(vapidPublicKey() && process.env.VAPID_PRIVATE_KEY?.trim());
}

function configureVapid(): boolean {
  const publicKey = vapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:support@easylean.app", publicKey, privateKey);
  return true;
}

export async function sendWebPush(
  sub: StoredPush,
  payload: { title: string; body: string; url: string },
): Promise<"sent" | "gone" | "skipped" | "error"> {
  if (!isPushAddress(sub.endpoint)) return "gone";
  if (!configureVapid()) return "skipped";
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      // A phone that was off should not get this morning's reminder tonight.
      { TTL: 3 * 3600, timeout: 8_000 },
    );
    return "sent";
  } catch (error) {
    const status = typeof error === "object" && error && "statusCode" in error ? Number((error as { statusCode?: number }).statusCode) : 0;
    if (status === 404 || status === 410) return "gone";
    return "error";
  }
}

export async function prunePushEndpoint(endpoint: string): Promise<void> {
  try {
    await asServer().from("push_subscriptions").delete().eq("endpoint", endpoint);
  } catch {
    // Best-effort prune.
  }
}

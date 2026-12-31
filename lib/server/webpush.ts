import { sendNotification, setVapidDetails } from "web-push";
import type { PushMessage } from "@/lib/logic/pushSchedule";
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

/** "Send test reminder" is a tool for us. On the live site it does not exist. */
export function pushTestAllowed(): boolean {
  const where = process.env.VERCEL_ENV;
  return where ? where !== "production" : process.env.NODE_ENV !== "production";
}

export async function sendWebPush(
  sub: StoredPush,
  payload: PushMessage,
): Promise<"sent" | "gone" | "skipped" | "error"> {
  if (!configureVapid()) return "skipped";
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      // A lunch reminder is no use at night, and a phone that sleeps should still show it now.
      { TTL: 2 * 3600, urgency: "high", timeout: 8_000 },
    );
    return "sent";
  } catch (error) {
    const status = typeof error === "object" && error && "statusCode" in error ? Number((error as { statusCode?: number }).statusCode) : 0;
    if (status === 404 || status === 410) return "gone";
    console.error(`A reminder was not taken by the push service: ${status || "no answer"}`);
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

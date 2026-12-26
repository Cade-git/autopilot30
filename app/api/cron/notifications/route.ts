import { NextResponse } from "next/server";
import {
  duePushSlots,
  localClock,
  normalizePushPreferences,
  PUSH_COPY,
  type PushSlot,
} from "@/lib/logic/pushSchedule";
import { prunePushEndpoint, sendWebPush, vapidReady } from "@/lib/server/webpush";
import { asServer } from "@/lib/server/supabase";

export const runtime = "nodejs";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function run(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!vapidReady()) return NextResponse.json({ ok: true, sent: 0, pruned: 0, message: "VAPID keys are not configured." }, { headers: { "Cache-Control": "no-store" } });

  const db = asServer();
  const now = new Date();
  let sent = 0;
  let pruned = 0;

  const { data: prefsRows, error } = await db.from("notification_preferences").select("*").eq("enabled", true);
  if (error) return NextResponse.json({ error: "try_again" }, { status: 503, headers: { "Cache-Control": "no-store" } });

  for (const row of prefsRows ?? []) {
    const prefs = normalizePushPreferences(row);
    const clock = localClock(now, prefs.timezone);
    const slots = duePushSlots(prefs, clock);
    if (!slots.length) continue;

    const { data: already } = await db
      .from("notification_sends")
      .select("slot")
      .eq("user_id", row.user_id)
      .eq("local_date", clock.date);
    const sentSlots = new Set((already ?? []).map((s) => s.slot as PushSlot));

    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", row.user_id);
    if (!subs?.length) continue;

    for (const slot of slots) {
      if (sentSlots.has(slot)) continue;
      const copy = PUSH_COPY[slot];
      let delivered = false;
      for (const sub of subs) {
        const result = await sendWebPush(sub, copy);
        if (result === "sent") {
          delivered = true;
          sent += 1;
        }
        if (result === "gone") {
          pruned += 1;
          await prunePushEndpoint(sub.endpoint);
        }
      }
      if (delivered) {
        await db.from("notification_sends").upsert({ user_id: row.user_id, slot, local_date: clock.date, sent_at: now.toISOString() });
      }
    }
  }

  return NextResponse.json({ ok: true, sent, pruned }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  return run(req);
}

export async function GET(req: Request) {
  return run(req);
}

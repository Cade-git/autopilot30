import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { combine, pushMessage, type PushDay } from "@/lib/logic/pushMessage";
import { dueSends, normalizePushPreferences, type DueSend } from "@/lib/logic/pushSchedule";
import { hasAppAccess } from "@/lib/server/access";
import type { Account } from "@/lib/server/account";
import { limited } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";
import { prunePushEndpoint, sendWebPush, vapidReady, type StoredPush } from "@/lib/server/webpush";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Vercel's free plan starts an hourly job anywhere within its hour, so two runs can be almost two hours apart.
 * Each reminder goes out with the first run after its time, and is dropped when it would be later than this.
 */
const LATEST = 120;
const PAGE = 200;
const AT_ONCE = 10;
/** Leaves time to finish what was started. Who is left gets theirs with the next run. */
const STOP_AFTER = 45_000;

interface Person { user_id: string; prefs: unknown; devices: StoredPush[] }

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function remind(person: Person, now: Date, count: { sent: number; pruned: number; failed: number }) {
  const due = dueSends(normalizePushPreferences(person.prefs), now, LATEST);
  if (!due.length) return;
  const claim = (d: DueSend) => db<boolean>("claim_push", { p_user: person.user_id, p_slot: d.slot, p_date: d.date });
  const mine: DueSend[] = [];
  for (const d of due) if (await claim(d)) mine.push(d);
  const { send } = combine(mine);
  for (const d of send) {
    let reached = false;
    let retry = false;
    try {
      const day = await db<(PushDay & { subscription: Account | null }) | null>("push_day", { p_user: person.user_id, p_date: d.date });
      const message = day && hasAppAccess(day.subscription) ? pushMessage(d.slot, d.date, day) : null;
      if (!message) continue; // nothing to say, so it stays claimed
      for (const device of person.devices) {
        const result = await sendWebPush(device, message);
        if (result === "sent") { reached = true; count.sent += 1; }
        if (result === "gone") { count.pruned += 1; await prunePushEndpoint(device.endpoint); }
        if (result === "error") { retry = true; count.failed += 1; }
      }
    } catch (error) {
      retry = true;
      count.failed += 1;
      console.error(error instanceof Error ? error.message : "Could not send a reminder");
    }
    if (retry && !reached) await db("release_push", { p_user: person.user_id, p_slot: d.slot, p_date: d.date });
  }
}

/** Sends the reminders that are due. Any schedule works: repeats, overlaps and missed runs neither double nor lose them. */
async function run(req: Request) {
  if (limited(req, "cron", 60)) return answer({ error: "slow_down" }, 429);
  if (!authorized(req)) return answer({ error: "unauthorized" }, 401);
  if (!vapidReady()) return answer({ ok: true, sent: 0, pruned: 0, message: "VAPID keys are not configured." });
  const now = new Date();
  const count = { sent: 0, pruned: 0, failed: 0 };
  try {
    for (let after: string | null = null; ; ) {
      const people: Person[] = await db<Person[]>("push_people", { p_after: after, p_limit: PAGE });
      for (let i = 0; i < people.length; i += AT_ONCE) {
        if (Date.now() - now.getTime() > STOP_AFTER) return answer({ ok: true, ...count, unfinished: true });
        await Promise.all(people.slice(i, i + AT_ONCE).map((p) =>
          remind(p, now, count).catch((error: unknown) => {
            count.failed += 1; // one person's trouble is not everybody's
            console.error(error instanceof Error ? error.message : "Could not remind somebody");
          })));
      }
      if (people.length < PAGE) return answer({ ok: true, ...count });
      after = people[people.length - 1].user_id;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read who to remind");
    return answer({ error: "try_again" }, 503);
  }
}

export const GET = run;
export const POST = run;

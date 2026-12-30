import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dueSends, normalizePushPreferences, pushMessage, startEarlyDue, tonightMessage, weekReadyMessage, type PushMessage, type PushPreferences, type PushSlot } from "@/lib/logic/pushSchedule";
import { pushDayFor, weekAheadFor } from "@/lib/server/pushDay";
import { smartReminderFor, tonightKitchenFor } from "@/lib/server/smartReminder";
import { db } from "@/lib/server/supabase";
import { prunePushEndpoint, sendWebPush, vapidReady, type StoredPush } from "@/lib/server/webpush";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Runs come every five minutes. A reminder still goes out after two missed ones, and is dropped when it would be later. */
const LATEST = 15;
const PAGE = 200;
const AT_ONCE = 10;
/** Leaves time to finish what was started. Who is left gets theirs with the next run. */
const STOP_AFTER = 45_000;

interface Person { user_id: string; prefs: unknown; devices: StoredPush[] }
interface Count { sent: number; pruned: number; failed: number }

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Null when it can't be worked out. The other reminders still go out. */
const orNull = <T,>(work: Promise<T | null>, problem: string): Promise<T | null> =>
  work.catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : problem);
    return null;
  });

/** What to say, or null when there is nothing left to remind them of. */
async function messageFor(slot: PushSlot, userId: string, date: string, prefs: PushPreferences, early: boolean): Promise<PushMessage | null> {
  if (slot === "use_soon") return orNull(smartReminderFor(userId, date), "Could not work out a food reminder");
  if (slot === "week_ready") return weekReadyMessage(await orNull(weekAheadFor(userId, date), "Could not read the week ahead"));
  const day = await orNull(pushDayFor(userId, date), "Could not read a day for a reminder");
  if (slot !== "tonight_dinner") return pushMessage(slot, day); // without a day it goes out in general words
  // The kitchen costs more to read, so only when there is a dinner to talk about.
  if (early || !tonightMessage(day)) return tonightMessage(day, null, early);
  return tonightMessage(day, await orNull(tonightKitchenFor(userId, date, prefs.useSoon), "Could not read the food at home"));
}

async function remind(person: Person, now: Date, count: Count) {
  let devices = person.devices;
  const prefs = normalizePushPreferences(person.prefs);
  const early = startEarlyDue(prefs, now, LATEST);
  const due = [...(early ? [{ slot: "tonight_dinner" as const, date: early, early: true }] : []), ...dueSends(prefs, now, LATEST).map((send) => ({ ...send, early: false }))];
  for (const { slot, date, early: inTheMorning } of due) {
    if (!devices.length) return;
    const message = await messageFor(slot, person.user_id, date, prefs, inTheMorning);
    if (!message) continue;
    const key = { p_user: person.user_id, p_slot: slot, p_date: date };
    // Claimed before sending: a run that dies half way loses one reminder, but nobody ever gets it twice.
    if (!(await db<boolean>("claim_push", key))) continue;
    let reached = false;
    let retry = false;
    for (const device of [...devices]) {
      const result = await sendWebPush(device, message);
      if (result === "sent") { reached = true; count.sent += 1; }
      if (result === "error") { retry = true; count.failed += 1; }
      if (result === "gone") {
        count.pruned += 1;
        devices = devices.filter((d) => d !== device);
        await prunePushEndpoint(device.endpoint);
      }
    }
    if (retry && !reached) await db("release_push", key);
  }
}

/** Sends the reminders that are due. Repeats and overlapping runs never send one twice. */
async function run(req: Request) {
  if (!authorized(req)) return answer({ error: "unauthorized" }, 401);
  if (!vapidReady()) return answer({ ok: true, sent: 0, pruned: 0, message: "VAPID keys are not configured." });
  const now = new Date();
  const count: Count = { sent: 0, pruned: 0, failed: 0 };
  try {
    for (let after: string | null = null; ; ) {
      const people: Person[] = await db<Person[]>("push_people", { p_after: after, p_limit: PAGE });
      for (let i = 0; i < people.length; i += AT_ONCE) {
        if (Date.now() - now.getTime() > STOP_AFTER) return answer({ ok: true, ...count, unfinished: true });
        await Promise.all(people.slice(i, i + AT_ONCE).map((person) =>
          remind(person, now, count).catch((error: unknown) => {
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

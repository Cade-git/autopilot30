import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { isPersonalKey } from "@/lib/logic/personal";
import { isEntry } from "@/lib/storage/validate";

/**
 * Saves a device's changes to the signed-in account and returns what other devices changed.
 * Body: { user, since, changes }. With the paywall on, lapsed subscribers can read what they logged but not add to it.
 */
export async function POST(req: Request) {
  if (limited(req, "sync", 240)) return fail(429, "slow_down");
  const body = await readFields(req, 300_000);
  if (body instanceof Response) return body;
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid, token } = access;
  if (!account || !token) return fail(401, "signed_out");
  // Another tab may have switched accounts. One person's log must never land in another's.
  if (body.user !== account.user_id) return fail(409, "other_account");
  if (overLimit(`sync|${account.user_id}`, 120)) return fail(429, "slow_down");

  const { since, changes } = body;
  if (!Number.isSafeInteger(since) || (since as number) < 0) return fail(400, "bad_request");
  if (typeof changes !== "object" || changes === null || Array.isArray(changes)) return fail(400, "bad_request");
  const entries = Object.entries(changes);
  if (entries.length && !paid) return fail(402, "not_paid");
  if (entries.length > 3_000 || !entries.every(([k, v]) => isEntry(k, v))) return fail(400, "bad_request");
  try {
    // As the signed-in person, so the database itself refuses anybody else's rows.
    const person = asPerson(token);
    const mine = Object.fromEntries(entries.filter(([k]) => isPersonalKey(k)));
    const rest = Object.fromEntries(entries.filter(([k]) => !isPersonalKey(k)));
    // Allergies and the other personal answers live in their own table (015). They go first, so a plan is never saved without them.
    const personal = await person.rpc("sync_my_personal", { p_changes: mine });
    if (personal.error) console.error(`Database sync_my_personal failed: ${personal.error.message}`);
    const { data, error } = await person.rpc("sync_my_data", { p_since: since, p_changes: rest });
    if (error) throw new Error(`Database sync_my_data failed: ${error.message}`);
    const result = data as { rev: number; entries: Record<string, unknown> } | null;
    if (!result) return fail(401, "signed_out");
    // Personal answers that could not be saved stay marked as unsent on the device. Everything else still syncs.
    return NextResponse.json(
      personal.error ? { ...result, personalLater: true } : { ...result, entries: { ...result.entries, ...(personal.data as Record<string, unknown> | null) } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sync failed");
    return fail(503, "try_again");
  }
}

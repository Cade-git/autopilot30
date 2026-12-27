import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { isEntry } from "@/lib/storage/validate";

const NO_SUCH_FUNCTION = "PGRST202";

const isTimes = (times: unknown, changes: object): boolean =>
  typeof times === "object" && times !== null && !Array.isArray(times) &&
  Object.entries(times).every(([k, at]) => Object.hasOwn(changes, k) && Number.isSafeInteger(at) && at >= 0);

/**
 * Saves a device's changes to the signed-in account and returns what other devices changed.
 * Body: { user, since, changes, times }. `times` says when each change was made, so the latest edit wins.
 * App versions from before recipes and reminders were synced send no times, and must not be told about them:
 * they would take an entry they don't know for one that was deleted. With the paywall on, lapsed subscribers can read what they logged but not add to it.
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

  const { since, changes, times } = body;
  if (!Number.isSafeInteger(since) || (since as number) < 0) return fail(400, "bad_request");
  if (typeof changes !== "object" || changes === null || Array.isArray(changes)) return fail(400, "bad_request");
  const entries = Object.entries(changes);
  if (entries.length && !paid) return fail(402, "not_paid");
  if (entries.length > 3_000 || !entries.every(([k, v]) => isEntry(k, v))) return fail(400, "bad_request");
  if (times !== undefined && !isTimes(times, changes)) return fail(400, "bad_request");
  try {
    // As the signed-in person, so the database itself refuses anybody else's rows.
    const db = asPerson(token);
    let { data, error } = times === undefined
      ? await db.rpc("sync_my_data", { p_since: since, p_changes: changes })
      : await db.rpc("sync_my_data_v2", { p_since: since, p_changes: changes, p_times: times });
    if (error?.code === NO_SUCH_FUNCTION && times !== undefined) {
      // Migration 008 has not been run yet: save what the old one can. The device keeps the rest and tries again.
      const known = Object.fromEntries(entries.filter(([k]) => !k.startsWith("recipe:") && k !== "reminders"));
      ({ data, error } = await db.rpc("sync_my_data", { p_since: since, p_changes: known }));
    }
    if (error) throw new Error(`Database sync_my_data failed: ${error.message}`);
    const result = data as { rev: number; entries: Record<string, unknown> } | null;
    return result ? NextResponse.json(result, { headers: { "Cache-Control": "no-store" } }) : fail(401, "signed_out");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sync failed");
    return fail(503, "try_again");
  }
}

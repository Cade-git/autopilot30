import { NextResponse } from "next/server";
import { addDays, isDateKey, toDateKey } from "@/lib/dates";
import { cleanName } from "@/lib/household";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { asMember, hashToken, invitedBy, isInviteToken, newInviteToken, NotReady, readHousehold, userOf } from "@/lib/server/household";
import { fail, readFields, tooFast, tooFastDevice } from "@/lib/server/request";

/**
 * A household: who joined, and what they see of each other. Reading works out everybody's view from their saved plans.
 * Changes run as the signed-in person, and the database decides whether they may.
 */
const json = (body: unknown) => NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
const PERSON = /^[a-z0-9]{1,12}$/;

async function caller() {
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid, token } = access;
  if (!account || !token) return fail(401, "signed_out");
  const denied = await consentDenied(account.user_id);
  if (denied) return denied;
  if (!paid) return fail(402, "not_paid");
  return { user: account.user_id, token };
}

const failed = (error: unknown) => {
  if (error instanceof NotReady) return fail(501, "not_ready");
  console.error(error instanceof Error ? error.message : "Household failed");
  return fail(503, "try_again");
};

/** The caller's own day. Never more than a day from ours. */
function dayOf(v: unknown): string {
  const now = toDateKey(new Date());
  return isDateKey(v) && v >= addDays(now, -1) && v <= addDays(now, 1) ? v : now;
}

export async function GET(req: Request) {
  const who = await caller();
  if (who instanceof Response) return who;
  if (tooFast("household", who.user, 30)) return fail(429, "slow_down");
  try {
    const view = await readHousehold(who.user, who.token, dayOf(new URL(req.url).searchParams.get("today")));
    return json({ user: who.user, ...view });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(req: Request) {
  const body = await readFields(req, 8_000);
  if (body instanceof Response) return body;

  // Before signing in: who sent this link. Says nothing without the whole link.
  if (body.action === "peek") {
    if (tooFastDevice(req, "household-peek", 20)) return fail(429, "slow_down");
    if (!isInviteToken(body.token)) return fail(404, "invalid");
    try {
      const from = await invitedBy(body.token);
      return from ? json(from) : fail(404, "invalid");
    } catch (error) {
      return failed(error);
    }
  }

  const who = await caller();
  if (who instanceof Response) return who;
  // Another tab may have switched accounts.
  if (body.user !== who.user) return fail(409, "other_account");
  if (tooFast("household-change", who.user, 120)) return fail(429, "slow_down");
  const run = async (name: string, args: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => {
    const result = await asMember<string>(who.token, name, args);
    return result === "ok" ? json({ ok: true, ...more }) : fail(result === "signed_out" ? 401 : 409, result);
  };
  const { person } = body;
  try {
    switch (body.action) {
      case "invite": {
        if (typeof person !== "string" || !PERSON.test(person)) return fail(400, "bad_request");
        if (tooFast("household-invite", who.user, 20, 3_600_000)) return fail(429, "slow_down");
        const token = newInviteToken();
        return await run("household_invite", { p_person: person, p_token_hash: hashToken(token) }, { token });
      }
      case "remove":
        if (typeof person !== "string" || !PERSON.test(person)) return fail(400, "bad_request");
        return await run("household_remove", { p_person: person });
      case "leave":
        return await run("household_leave");
      case "join": {
        const name = typeof body.name === "string" ? cleanName(body.name) : "";
        if (!isInviteToken(body.token)) return fail(409, "invalid");
        if (!name) return fail(400, "bad_request");
        return await run("household_join", { p_token_hash: hashToken(body.token), p_name: name });
      }
      case "share_own":
        if (typeof body.on !== "boolean") return fail(400, "bad_request");
        return await run("household_share_own", { p_on: body.on });
      case "check": {
        const { plan, week, key, checked } = body;
        if (typeof body.who !== "string" || typeof plan !== "string" || !/^[\w-]{1,40}$/.test(plan) || typeof key !== "string" || !key || key.length > 160 ||
          !Number.isInteger(week) || (week as number) < 0 || (week as number) > 4 || typeof checked !== "boolean") return fail(400, "bad_request");
        const user = await userOf(who.token, body.who);
        if (!user) return fail(409, "invalid");
        return await run("household_check", { p_user: user, p_plan: plan, p_week: week, p_key: key, p_checked: checked });
      }
      case "checks_done": {
        const { seqs } = body;
        if (!Array.isArray(seqs) || seqs.length > 600 || !seqs.every((n) => Number.isSafeInteger(n))) return fail(400, "bad_request");
        return await run("household_checks_done", { p_seqs: seqs });
      }
      default:
        return fail(400, "bad_request");
    }
  } catch (error) {
    return failed(error);
  }
}

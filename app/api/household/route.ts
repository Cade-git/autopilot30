import { NextResponse } from "next/server";
import { addDays, isDateKey, toDateKey } from "@/lib/dates";
import { cleanName } from "@/lib/household";
import { checkAccess } from "@/lib/server/access";
import { MAX_PLAUSIBLE_AGE } from "@/lib/config";
import { HOUSEHOLD_NOTICE_VERSION, householdSharingOpen } from "@/lib/householdNotice";
import { consentDenied, currentConsentDenied, readConsent } from "@/lib/server/consent";
import { asMember, hashToken, invitedBy, isInviteToken, newInviteToken, NotReady, readHousehold, shareAs, userOf } from "@/lib/server/household";
import { fail, readFields, tooFast, tooFastDevice } from "@/lib/server/request";

/**
 * A household: who joined, and what they see of each other. Reading works out everybody's view from their saved plans.
 * Changes run as the signed-in person, and the database decides whether they may.
 */
const json = (body: unknown) => NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
const PERSON = /^[a-z0-9]{1,12}$/;

async function caller() {
  const access = await checkAccess(readConsent);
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
    if (!householdSharingOpen()) return fail(501, "not_ready");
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
  const said = (result: string, more: Record<string, unknown> = {}) =>
    result === "ok" ? json({ ok: true, ...more }) : fail(result === "signed_out" ? 401 : result === "consent_required" ? 403 : 409, result);
  const run = async (name: string, args: Record<string, unknown> = {}) => said(await asMember<string>(who.token, name, args));
  // Before anything is shared: the current Terms, and the household notice as it is now.
  const mayShare = async () => (householdSharingOpen() ? await currentConsentDenied(who.user) : fail(501, "not_ready"));
  const agreed = body.agreed === true && body.notice === HOUSEHOLD_NOTICE_VERSION;
  const { person } = body;
  try {
    switch (body.action) {
      case "invite": {
        if (typeof person !== "string" || !PERSON.test(person)) return fail(400, "bad_request");
        const denied = await mayShare();
        if (denied) return denied;
        if (tooFast("household-invite", who.user, 20, 3_600_000)) return fail(429, "slow_down");
        const token = newInviteToken();
        return said(await shareAs(who.user, "invite", { person, hash: hashToken(token) }, agreed), { token });
      }
      case "remove":
        if (typeof person !== "string" || !PERSON.test(person)) return fail(400, "bad_request");
        return await run("household_remove", { p_person: person });
      case "leave":
        return await run("household_leave");
      case "end":
        return await run("household_end");
      case "join": {
        const name = typeof body.name === "string" ? cleanName(body.name) : "";
        if (!isInviteToken(body.token)) return fail(409, "invalid");
        if (!name) return fail(400, "bad_request");
        const denied = await mayShare();
        if (denied) return denied;
        // Somebody without a plan never answered the quiz's age question. It is only checked here, not stored.
        if (typeof body.age !== "number" || !Number.isInteger(body.age) || body.age < 18 || body.age > MAX_PLAUSIBLE_AGE) return fail(400, "adults_only");
        return said(await shareAs(who.user, "join", { name, hash: hashToken(body.token) }, agreed));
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

import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentMethodFor, recordConsentEventRequired } from "@/lib/server/consent";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";

/** Records the current Terms and Privacy versions. Inserts a new row when an older version is already stored. */
export async function POST(req: Request) {
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (limited(req, "agree", 20)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  if (overLimit(`agree|${access.account.user_id}`, 8)) return fail(429, "slow_down");
  if (body.agreed !== true) return fail(400, "not_agreed");
  try {
    const method = await consentMethodFor(access.account.user_id);
    await recordConsentEventRequired(access.account.user_id, method, { skipIfCurrent: true });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not record consent");
    return fail(503, "try_again");
  }
}

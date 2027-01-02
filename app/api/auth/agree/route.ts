import { NextResponse } from "next/server";
import { consentProblem } from "@/lib/consentVersion";
import { checkAccess } from "@/lib/server/access";
import { consentMethodFor, consentProof, recordConsentEventRequired } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";

/** Records the current Terms and Privacy versions. Inserts a new row when an older version is already stored. */
export async function POST(req: Request) {
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (flooded(req, "agree", 8)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  if (tooFast("agree", access.account.user_id, 8) || (await tooManyShared("agree", access.account.user_id, 8))) return fail(429, "slow_down");
  const problem = consentProblem(body);
  if (problem) return fail(problem === "not_agreed" ? 400 : 409, problem);
  try {
    const method = await consentMethodFor(access.account.user_id);
    await recordConsentEventRequired(access.account.user_id, method, consentProof(req), { skipIfCurrent: true });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not record consent");
    return fail(503, "try_again");
  }
}

import { NextResponse } from "next/server";
import { readPassword, replacePassword, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";
import { redeemReset } from "@/lib/server/supabase";

/** Sets a new password with the token from the email, signs out every other device and signs this one in. */
export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  // Checked first: the token works only once.
  const password = readPassword(body.password);
  if (!password) return fail(400, "bad_password");
  if (typeof body.token !== "string" || !/^[\w-]{10,200}$/.test(body.token)) return fail(400, "bad_link");
  try {
    if (await tooManyFromVisitor(req, "reset", 10, 900)) return fail(429, "slow_down");
    const found = await redeemReset(body.token, visitorIp(req));
    if ("error" in found) return found.status >= 500 ? fail(502, "try_again") : fail(400, "bad_link");
    if ((await replacePassword(found.user, password)) === "weak") return fail(400, "bad_password");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Password reset failed");
    return fail(502, "try_again");
  }
}

import { NextResponse } from "next/server";
import { readEmail, sessionOf, signIn, tooMany, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";
import { checkPassword } from "@/lib/server/supabase";

export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  const email = readEmail(body.email);
  const password = body.password;
  if (!email || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) return fail(401, "wrong_login");
  try {
    // Per visitor, and per address so that many visitors cannot guess at one account together. The second is
    // high, or one stranger could keep someone out of their own account.
    if (await tooManyFromVisitor(req, "signin", 20, 900)) return fail(429, "slow_down");
    if (await tooMany("signin-email", email, 300, 3600)) return fail(429, "slow_down");
    const no = await sessionOf(email);
    const found = await checkPassword(email, password, visitorIp(req));
    if ("error" in found) {
      if (found.status === 429) return fail(429, "slow_down");
      if (found.status === 400) return fail(401, "wrong_login");
      throw new Error(`Supabase could not check a password: ${found.error}`);
    }
    await signIn(found.user, no);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sign-in failed");
    return fail(502, "try_again");
  }
}

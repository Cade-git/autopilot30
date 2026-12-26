import { NextResponse } from "next/server";
import { readEmail, signIn, tooMany, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";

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
    const result = await signIn(email, password, visitorIp(req));
    if (result === "slow_down") return fail(429, "slow_down");
    if (result === "wrong") return fail(401, "wrong_login");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sign-in failed");
    return fail(502, "try_again");
  }
}

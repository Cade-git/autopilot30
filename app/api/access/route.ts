import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { fail, limited } from "@/lib/server/request";

/** Tells the app who is signed in and whether they have paid. */
export async function GET(req: Request) {
  if (limited(req, "access", 120)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  return NextResponse.json(
    { paid: access.paid, user: access.account?.user_id ?? null, email: access.account?.email ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

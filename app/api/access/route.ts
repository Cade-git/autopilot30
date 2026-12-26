import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { renewSession } from "@/lib/server/account";
import { fail, limited } from "@/lib/server/request";

/** Tells the app who is signed in and whether they have paid. */
export async function GET(req: Request) {
  if (limited(req, "access", 120)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (access.account) await renewSession();
  return NextResponse.json({ paid: access.paid, user: access.account?.id ?? null }, { headers: { "Cache-Control": "no-store" } });
}

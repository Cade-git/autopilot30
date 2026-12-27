import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { firstTouch, REF_COOKIE, refCookie } from "@/lib/referral";

/** A creator's link. Remembers who sent the visitor and always lands on the home page, even with a mistyped code. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = firstTouch((await params).code, req.cookies.get(REF_COOKIE)?.value);
  const res = new NextResponse(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store" } });
  if (code) res.cookies.set(REF_COOKIE, code, refCookie());
  return res;
}

import { NextResponse } from "next/server";
import { creatorCode, REF_COOKIE, refCookie } from "@/lib/referral";

/** A creator's link. Remembers who sent the visitor and always lands on the home page, even with a mistyped code. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = creatorCode((await params).code);
  const res = new NextResponse(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store" } });
  if (code) res.cookies.set(REF_COOKIE, code, refCookie());
  return res;
}

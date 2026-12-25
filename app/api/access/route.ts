import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, checkAccess, cookieOptions } from "@/lib/server/access";

export async function GET() {
  const jar = await cookies();
  const { paid, renewed } = await checkAccess(jar.get(ACCESS_COOKIE)?.value);
  if (renewed) jar.set(ACCESS_COOKIE, renewed, cookieOptions(ACCESS_MAX_AGE));
  return NextResponse.json({ paid }, { headers: { "Cache-Control": "no-store" } });
}

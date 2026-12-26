import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, checkAccess, CHECKOUT_COOKIE, CHECKOUT_MAX_AGE, cookieOptions, newNonce, readCheckout } from "@/lib/server/access";

export async function GET() {
  const jar = await cookies();
  const { paid, renewed } = await checkAccess(jar.get(ACCESS_COOKIE)?.value);
  if (renewed) jar.set(ACCESS_COOKIE, renewed, cookieOptions(ACCESS_MAX_AGE));
  // Given out before anyone presses "buy", so two quick presses belong to the same browser.
  if (!paid && !readCheckout(jar.get(CHECKOUT_COOKIE)?.value)) jar.set(CHECKOUT_COOKIE, `${newNonce()}.`, cookieOptions(CHECKOUT_MAX_AGE));
  return NextResponse.json({ paid }, { headers: { "Cache-Control": "no-store" } });
}

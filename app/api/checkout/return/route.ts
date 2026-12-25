import { cookies } from "next/headers";
import {
  ACCESS_COOKIE, ACCESS_MAX_AGE, CHECKOUT_COOKIE, checkAccess, cookieOptions, readCheckout, redeem,
} from "@/lib/server/access";
import { limited } from "@/lib/server/request";

const go = (path: string) =>
  new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

/** Stripe sends the buyer here. Access is granted only for a purchase this browser made. */
export async function GET(req: Request) {
  const jar = await cookies();
  const { paid } = await checkAccess(jar.get(ACCESS_COOKIE)?.value);
  if (limited(req, "return", 30)) return go(paid ? "/success" : "/?checkout=retry#price");

  const started = readCheckout(jar.get(CHECKOUT_COOKIE)?.value);
  const id = new URL(req.url).searchParams.get("session_id") ?? started?.id;
  if (!started || !id) return go(paid ? "/success" : "/?checkout=unpaid#price");
  // Always look at the new purchase first: an older cookie may name a subscription that has ended.
  const result = await redeem(id, started.nonce);
  if (typeof result === "string") return go(paid ? "/success" : `/?checkout=${result}#price`);
  jar.set(ACCESS_COOKIE, result.token, cookieOptions(ACCESS_MAX_AGE));
  return go("/success");
}

import { cookies } from "next/headers";
import { cookieOptions, readNext, signInWithGoogle } from "@/lib/server/account";
import { redirectTo, visitorIp } from "@/lib/server/request";
import { redeemGoogleCode } from "@/lib/server/supabase";
import { OAUTH_COOKIE } from "../oauth";

/** Google and Supabase send the visitor back here. */
export async function GET(req: Request) {
  const jar = await cookies();
  const [verifier, next] = (jar.get(OAUTH_COOKIE)?.value ?? "").split(".");
  jar.set(OAUTH_COOKIE, "", cookieOptions(0));
  const code = new URL(req.url).searchParams.get("code");
  if (!verifier || !code || code.length > 500) return redirectTo("/login?problem=google");
  try {
    const found = await redeemGoogleCode(code, verifier, visitorIp(req));
    if ("error" in found) throw new Error(`Google sign-in was refused: ${found.error}`);
    await signInWithGoogle(found.user);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo("/login?problem=google");
  }
  const plan = readNext(next);
  return redirectTo(plan ? `/login?next=${plan}` : "/login");
}

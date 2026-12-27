import { cookies } from "next/headers";
import { googleUrl, readNext, readReturnPath } from "@/lib/server/account";
import { accountsReady, siteUrl } from "@/lib/server/env";
import { redirectTo } from "@/lib/server/request";
import { cookieOptions } from "@/lib/server/supabase";
import { NEXT_COOKIE } from "../oauth";

/** "Continue with Google". The code that comes back only works together with this browser's cookies. */
export async function GET(req: Request) {
  const site = siteUrl();
  if (!accountsReady() || !site) return redirectTo("/login?problem=google");
  try {
    const url = await googleUrl(`${site}/api/auth/callback`);
    const raw = new URL(req.url).searchParams.get("next");
    const next = readNext(raw) ?? readReturnPath(raw);
    (await cookies()).set(NEXT_COOKIE, next ?? "", { ...cookieOptions, maxAge: next ? 900 : 0 });
    return redirectTo(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo("/login?problem=google");
  }
}

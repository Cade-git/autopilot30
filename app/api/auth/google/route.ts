import { cookies } from "next/headers";
import { googleUrl, readNext } from "@/lib/server/account";
import { accountsReady, siteUrl } from "@/lib/server/env";
import { limited, redirectTo } from "@/lib/server/request";
import { cookieOptions } from "@/lib/server/supabase";
import { NEXT_COOKIE } from "../oauth";

/** "Continue with Google". The code that comes back only works together with this browser's cookies. */
export async function GET(req: Request) {
  if (limited(req, "google", 30)) return redirectTo("/login?problem=google");
  const site = siteUrl();
  if (!accountsReady() || !site) return redirectTo("/login?problem=google");
  try {
    const url = await googleUrl(`${site}/api/auth/callback`);
    const next = readNext(new URL(req.url).searchParams.get("next"));
    (await cookies()).set(NEXT_COOKIE, next ?? "", { ...cookieOptions, maxAge: next ? 900 : 0 });
    return redirectTo(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo("/login?problem=google");
  }
}

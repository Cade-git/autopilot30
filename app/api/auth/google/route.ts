import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieOptions, readNext } from "@/lib/server/account";
import { accountsReady, siteUrl } from "@/lib/server/env";
import { redirectTo } from "@/lib/server/request";
import { googleUrl } from "@/lib/server/supabase";
import { OAUTH_COOKIE } from "../oauth";

/** "Continue with Google". The code that comes back only works together with this browser's cookie. */
export async function GET(req: Request) {
  const site = siteUrl();
  if (!accountsReady() || !site) return redirectTo("/login?problem=google");
  const verifier = randomBytes(48).toString("base64url");
  const next = readNext(new URL(req.url).searchParams.get("next")) ?? "";
  (await cookies()).set(OAUTH_COOKIE, `${verifier}.${next}`, cookieOptions(900));
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return redirectTo(googleUrl(`${site}/api/auth/callback`, challenge));
}

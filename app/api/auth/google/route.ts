import { cookies } from "next/headers";
import { googleUrl, readNext, readReturnPath } from "@/lib/server/account";
import { setAttributionCookie } from "@/lib/server/attribution";
import { CONSENT_COOKIE, CONSENT_COOKIE_OPTIONS, makeConsentCookieValue } from "@/lib/server/consent";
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
    const params = new URL(req.url).searchParams;
    const raw = params.get("next");
    const next = readNext(raw) ?? readReturnPath(raw);
    const jar = await cookies();
    jar.set(NEXT_COOKIE, next ?? "", { ...cookieOptions, maxAge: next ? 900 : 0 });
    setAttributionCookie(jar, { ref: params.get("ref"), utm_source: params.get("utm_source") });
    // Sign-up ticks the agreement box before this redirect. The cookie only records that consent was given.
    if (params.get("consent") === "1") {
      const value = makeConsentCookieValue();
      if (value) jar.set(CONSENT_COOKIE, value, CONSENT_COOKIE_OPTIONS);
    } else {
      jar.set(CONSENT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    }
    return redirectTo(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo("/login?problem=google");
  }
}

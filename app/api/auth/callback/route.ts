import { cookies } from "next/headers";
import { readNext, readReturnPath, signInWithGoogle } from "@/lib/server/account";
import { applySignupAttribution, clearAttributionCookie, readAttributionCookie } from "@/lib/server/attribution";
import { CONSENT_COOKIE, consentCookieValid, consentProof, recordConsentEventRequired } from "@/lib/server/consent";
import { redirectTo, visitorIp } from "@/lib/server/request";
import { cookieOptions } from "@/lib/server/supabase";
import { googleProblemPath, NEXT_COOKIE } from "../oauth";

/** Google and Supabase send the visitor back here. */
export async function GET(req: Request) {
  const jar = await cookies();
  const next = jar.get(NEXT_COOKIE)?.value;
  const consent = jar.get(CONSENT_COOKIE)?.value;
  const attribution = readAttributionCookie(jar);
  jar.set(NEXT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  jar.set(CONSENT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  clearAttributionCookie(jar);
  const failed = googleProblemPath(!!consent, readNext(next) ?? readReturnPath(next));
  const code = new URL(req.url).searchParams.get("code");
  if (!code || code.length > 500) return redirectTo(failed);
  try {
    const userId = await signInWithGoogle(code, visitorIp(req));
    if (consentCookieValid(consent)) {
      try {
        await recordConsentEventRequired(userId, "google", consentProof(req), { skipIfPresent: true });
      } catch (error) {
        // Not agreed as far as we can prove, so every app page and route sends this account to /agree.
        console.error(error instanceof Error ? error.message : "Could not record consent");
      }
    }
    try {
      await applySignupAttribution(userId, attribution);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Could not save sign-up attribution");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo(failed);
  }
  const plan = readNext(next);
  const path = readReturnPath(next);
  if (plan) return redirectTo(`/login?next=${plan}`);
  if (path) return redirectTo(`/login?next=${encodeURIComponent(path)}`);
  return redirectTo("/login");
}

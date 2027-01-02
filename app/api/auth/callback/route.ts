import { cookies } from "next/headers";
import { insightsEnabled, signalsOptOut } from "@/lib/insights/flag";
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
  let joined = false;
  const failed = googleProblemPath(!!consent, readNext(next) ?? readReturnPath(next));
  const code = new URL(req.url).searchParams.get("code");
  if (!code || code.length > 500) return redirectTo(failed);
  try {
    const userId = await signInWithGoogle(code, visitorIp(req));
    if (consentCookieValid(consent)) {
      try {
        joined = await recordConsentEventRequired(userId, "google", consentProof(req), { skipIfPresent: true });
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
  // Tells the next page that this is a new account, for the visit counts (see components/insights).
  const mark = joined && insightsEnabled() && !signalsOptOut(req.headers) ? "joined=1" : "";
  if (plan) return redirectTo(`/login?next=${plan}${mark && `&${mark}`}`);
  if (path) return redirectTo(`/login?next=${encodeURIComponent(path)}${mark && `&${mark}`}`);
  return redirectTo(`/login${mark && `?${mark}`}`);
}

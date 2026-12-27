import { cookies } from "next/headers";
import { readNext, signInWithGoogle } from "@/lib/server/account";
import { limited, redirectTo, visitorIp } from "@/lib/server/request";
import { cookieOptions } from "@/lib/server/supabase";
import { NEXT_COOKIE } from "../oauth";

/** Google and Supabase send the visitor back here. */
export async function GET(req: Request) {
  if (limited(req, "google-back", 30)) return redirectTo("/login?problem=google");
  const jar = await cookies();
  const next = jar.get(NEXT_COOKIE)?.value;
  jar.set(NEXT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  const code = new URL(req.url).searchParams.get("code");
  if (!code || code.length > 500) return redirectTo("/login?problem=google");
  try {
    await signInWithGoogle(code, visitorIp(req));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Google sign-in failed");
    return redirectTo("/login?problem=google");
  }
  const plan = readNext(next);
  return redirectTo(plan ? `/login?next=${plan}` : "/login");
}

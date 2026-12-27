import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { firstTouch, REF_COOKIE, refCookie } from "@/lib/referral";
import { accountsReady } from "@/lib/server/env";
import { visitorIp } from "@/lib/server/request";
import { SESSION_COOKIE, visitorAuth } from "@/lib/server/supabase";

type NewCookie = Parameters<Parameters<typeof visitorAuth>[0]["setAll"]>[0][number];

/** Supabase's sign-ins last an hour and are then renewed. That happens here, because pages can't set cookies. */
async function renewSignIn(request: NextRequest): Promise<NewCookie[]> {
  const fresh: NewCookie[] = [];
  if (!accountsReady() || !request.cookies.getAll().some((c) => c.name.startsWith(SESSION_COOKIE))) return fresh;
  try {
    await visitorAuth({
      getAll: () => request.cookies.getAll(),
      setAll: (all) => {
        for (const cookie of all) {
          request.cookies.set(cookie.name, cookie.value); // for the page being opened
          fresh.push(cookie); // for the browser
        }
      },
    }, visitorIp(request)).getSession();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "A sign-in could not be renewed");
  }
  return fresh;
}

/** Keeps people signed in, and lets only our own scripts run: each page gets a one-time code that its scripts must carry. */
export async function proxy(request: NextRequest) {
  const cookies = await renewSignIn(request);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev}`,
    "style-src 'self' 'unsafe-inline'", // React and the chart set style attributes
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'", // the browser never talks to Supabase itself
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
  // The other form of a creator's or friend's link (?ref=code), on any page. See app/r/[code]/route.ts.
  const creator = request.nextUrl.pathname.startsWith("/api/") ? null : firstTouch(request.nextUrl.searchParams.get("ref"), request.cookies.get(REF_COOKIE)?.value);
  if (creator) response.cookies.set(REF_COOKIE, creator, refCookie());
  return response;
}

// next.config.ts sets a policy for the skipped paths.
export const config = { matcher: ["/((?!_next/static/|_next/image).*)"] };

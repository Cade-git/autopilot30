import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { accountsReady, supabaseUrl } from "@/lib/server/env";
import {
  ACCESS_COOKIE_OPTIONS,
  cookieMatches,
  DEMO_ACCESS_COOKIE,
  demoAccessKey,
  FILM_ACCESS_COOKIE,
  filmAccessKey,
  isAppPath,
  isDemoPath,
  keysMatch,
  signInRedirect,
} from "@/lib/server/gates";
import { createHash } from "node:crypto";
import { isPublicFile, renewOnce, signInIsOver } from "@/lib/server/renewOnce";
import { visitorIp } from "@/lib/server/request";
import { SESSION_COOKIE, visitorAuth } from "@/lib/server/supabase";

type NewCookie = Parameters<Parameters<typeof visitorAuth>[0]["setAll"]>[0][number];

/** Supabase's sign-ins last an hour and are then renewed. That happens here, because pages can't set cookies. */
async function renewSignIn(request: NextRequest): Promise<NewCookie[]> {
  const session = request.cookies.getAll().filter((c) => c.name.startsWith(SESSION_COOKIE));
  if (!accountsReady() || !session.length || isPublicFile(request.nextUrl.pathname)) return [];
  // The cookie exactly as the browser sent it: every request of one burst has the same one.
  const key = createHash("sha256").update(session.map((c) => `${c.name}=${c.value}`).sort().join(";")).digest("hex");
  const original = request.cookies.getAll();
  const fresh = (await renewOnce(key, async () => {
    const set: NewCookie[] = [];
    let gone = false;
    try {
      const { error } = await visitorAuth({
        getAll: () => original,
        setAll: (all) => void set.push(...all),
      }, visitorIp(request)).getSession();
      gone = signInIsOver(error);
      if (error && !gone) console.error(`A sign-in could not be renewed: ${error.code ?? error.name}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "A sign-in could not be renewed");
    }
    return { set, gone };
  })) as NewCookie[];
  for (const cookie of fresh) request.cookies.set(cookie.name, cookie.value); // for the page being opened
  return fresh; // for the browser
}

/** Supabase was asked and could not say. That is not the same as "nobody is signed in". */
const noVerdict = (error: { name?: string; status?: number } | null): boolean =>
  !!error && error.name !== "AuthSessionMissingError" && (error.name === "AuthRetryableFetchError" || error.status === 429 || (error.status ?? 0) >= 500);

/**
 * Whether to open an app page. The pages hold nobody's data: every request for data checks the sign-in itself. So
 * while Supabase is down a visit opens the copy on the device instead of asking somebody to sign in when nobody can.
 */
async function hasRealSession(request: NextRequest): Promise<boolean> {
  if (!accountsReady() || !request.cookies.getAll().some((c) => c.name.startsWith(SESSION_COOKIE))) return false;
  try {
    const { data, error } = await visitorAuth({
      getAll: () => request.cookies.getAll(),
      setAll: (all) => {
        for (const cookie of all) request.cookies.set(cookie.name, cookie.value);
      },
    }, visitorIp(request)).getUser();
    return !!data.user || (request.method === "GET" && noVerdict(error));
  } catch {
    return request.method === "GET";
  }
}

function applyCookies(response: NextResponse, cookies: NewCookie[]) {
  for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
  return response;
}

function redirectHome(request: NextRequest, cookies: NewCookie[]) {
  return applyCookies(NextResponse.redirect(new URL("/", request.url)), cookies);
}

function stripParams(request: NextRequest, names: string[]) {
  const url = request.nextUrl.clone();
  for (const name of names) url.searchParams.delete(name);
  return url;
}

function withAccessCookie(response: NextResponse, name: string, value: string) {
  response.cookies.set(name, value, ACCESS_COOKIE_OPTIONS);
  return response;
}

function noIndex(response: NextResponse) {
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/** Keeps people signed in, gates demo/film, and lets only our own scripts run. */
export async function proxy(request: NextRequest) {
  const cookies = await renewSignIn(request);
  const { pathname, searchParams } = request.nextUrl;
  const demoKey = demoAccessKey();
  const filmKey = filmAccessKey();
  const demoCookie = request.cookies.get(DEMO_ACCESS_COOKIE)?.value;
  const filmCookie = request.cookies.get(FILM_ACCESS_COOKIE)?.value;
  const demoOk = cookieMatches(demoCookie, demoKey);
  const filmOk = cookieMatches(filmCookie, filmKey);
  const demoQuery = searchParams.get("demo") === "1";
  const filmQuery = searchParams.get("film") === "1";

  if (isDemoPath(pathname) || (pathname === "/" && demoQuery)) {
    const given = searchParams.get("key");
    if (keysMatch(given, demoKey)) {
      const dest = stripParams(request, ["key"]);
      if (pathname === "/" && demoQuery) dest.pathname = "/demo";
      return noIndex(withAccessCookie(applyCookies(NextResponse.redirect(dest), cookies), DEMO_ACCESS_COOKIE, demoKey!));
    }
    if (!demoOk) return redirectHome(request, cookies);
  }

  if (pathname === "/film" || (pathname === "/" && filmQuery)) {
    const given = searchParams.get("k");
    if (keysMatch(given, filmKey)) {
      const dest = stripParams(request, ["k"]);
      return noIndex(withAccessCookie(applyCookies(NextResponse.redirect(dest), cookies), FILM_ACCESS_COOKIE, filmKey!));
    }
    if (!filmOk) return redirectHome(request, cookies);
  } else if (filmQuery && !filmOk) {
    const dest = stripParams(request, ["film", "k"]);
    return applyCookies(NextResponse.redirect(dest), cookies);
  }

  if (isAppPath(pathname) && !demoOk && !filmOk && !(await hasRealSession(request))) {
    // 303 turns a post (the phone's share menu) into a normal visit to the sign-in page.
    const status = request.method === "POST" ? 303 : 307;
    return applyCookies(NextResponse.redirect(new URL(signInRedirect(pathname, request.nextUrl.search), request.url), status), cookies);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  const storage = supabaseUrl();
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev}`,
    "style-src 'self' 'unsafe-inline'", // React and the chart set style attributes
    "img-src 'self' data:",
    "media-src 'self' blob:", // reads the length of a chosen video before it is uploaded
    "font-src 'self'",
    // Only for uploading a recipe video to a one-time address. Everything else goes through our own server.
    `connect-src 'self'${storage ? ` ${storage}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  if (isDemoPath(pathname) || pathname === "/film" || filmQuery) noIndex(response);
  applyCookies(response, cookies);
  return response;
}

// Nothing is decided here about files that are the same for everybody. next.config.ts sets a policy for the skipped paths.
export const config = { matcher: ["/((?!_next/static/|_next/image|meals/(?:thumbs/)?[\\w-]+\\.webp$|icons/[\\w-]+\\.png$).*)"] };

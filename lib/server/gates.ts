import { timingSafeEqual } from "node:crypto";
import { cookieOptions } from "./supabase";

/** Team-only demo. Query `?key=` must match this server env. Never give it a NEXT_PUBLIC_ name. */
export const DEMO_ACCESS_COOKIE = "__Host-easylean_demo";
/** Team-only filming. Query `?k=` must match this server env. Never give it a NEXT_PUBLIC_ name. */
export const FILM_ACCESS_COOKIE = "__Host-easylean_film";

export const ACCESS_COOKIE_OPTIONS = { ...cookieOptions, maxAge: 60 * 60 * 12 } as const;

const text = (name: string) => process.env[name]?.trim() || null;

export const demoAccessKey = () => text("DEMO_ACCESS_KEY");
export const filmAccessKey = () => text("FILM_ACCESS_KEY");

/** Constant-time compare. Unset env or empty input never matches. */
export function keysMatch(given: string | null | undefined, expected: string | null): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function cookieMatches(cookie: string | undefined, expected: string | null): boolean {
  return keysMatch(cookie, expected);
}

const APP_PATHS = [
  "/today",
  "/meals",
  "/groceries",
  "/progress",
  "/settings",
  "/account",
  "/success",
  "/app",
  "/restore",
  "/household",
  "/onboarding/finish",
] as const;

/** Public image files (e.g. /meals/m38.webp from public/) are never app pages, so the landing can show them signed out. */
const PUBLIC_IMAGE = /\.(webp|png|jpe?g|gif|svg|avif|ico)$/i;

export function isAppPath(pathname: string): boolean {
  if (PUBLIC_IMAGE.test(pathname)) return false;
  return APP_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function isDemoPath(pathname: string): boolean {
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

export function isFilmEntry(pathname: string, film: string | null): boolean {
  return pathname === "/film" || film === "1";
}

/** Internal return path after sign-in. Rejects open redirects. */
export function readReturnPath(v: unknown): string | null {
  if (typeof v !== "string" || v.length === 0 || v.length > 200) return null;
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\") || v.includes("://")) return null;
  const path = v.split("?")[0] ?? v;
  if (path === "/signin" || path === "/login" || path === "/demo" || path.startsWith("/demo/") || path === "/film") return null;
  if (isAppPath(path) || path === "/onboarding" || path === "/onboarding/plan" || path === "/paywall" || path === "/join") return path;
  return null;
}

export function signInRedirect(pathname: string, search = ""): string {
  const next = `${pathname}${search}`;
  const safe = readReturnPath(pathname) ? next : pathname;
  const params = new URLSearchParams({ next: safe.startsWith("/") ? safe : "/today" });
  return `/signin?${params.toString()}`;
}

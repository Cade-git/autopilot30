import { sanitizeRefCode } from "@/lib/sharePlan";
import { asServer, cookieOptions, db } from "./supabase";

/** Carries landing ?ref= / utm_source across the Google round trip. */
export const ATTR_COOKIE = "__Host-easylean_attr";
export const ATTR_COOKIE_MAX_AGE = 60 * 30;
export const ATTR_COOKIE_OPTIONS = { ...cookieOptions, maxAge: ATTR_COOKIE_MAX_AGE } as const;
/** First Google sign-in only: skip accounts older than this. */
export const NEW_ACCOUNT_MS = 10 * 60 * 1000;

export interface Attribution {
  ref: string | null;
  utm_source: string | null;
}

export interface AttrCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: { httpOnly: boolean; secure: boolean; sameSite: "lax"; path: string; maxAge: number }): void;
}

/** Same allowlist and length as RefCapture / sanitizeRefCode. */
export function sanitizeAttributionValue(raw: unknown): string | null {
  return typeof raw === "string" ? sanitizeRefCode(raw) : null;
}

export function sanitizeAttribution(input: { ref?: unknown; utm_source?: unknown } | null | undefined): Attribution {
  return {
    ref: sanitizeAttributionValue(input?.ref),
    utm_source: sanitizeAttributionValue(input?.utm_source),
  };
}

export function encodeAttributionCookie(attr: Attribution): string | null {
  const clean = sanitizeAttribution(attr);
  if (!clean.ref && !clean.utm_source) return null;
  const params = new URLSearchParams();
  if (clean.ref) params.set("ref", clean.ref);
  if (clean.utm_source) params.set("utm_source", clean.utm_source);
  return params.toString();
}

export function decodeAttributionCookie(raw: string | null | undefined): Attribution {
  if (!raw) return { ref: null, utm_source: null };
  try {
    const params = new URLSearchParams(raw);
    return sanitizeAttribution({ ref: params.get("ref"), utm_source: params.get("utm_source") });
  } catch {
    return { ref: null, utm_source: null };
  }
}

export function setAttributionCookie(jar: AttrCookieJar, input: { ref?: unknown; utm_source?: unknown }): void {
  const value = encodeAttributionCookie(sanitizeAttribution(input));
  if (!value) {
    clearAttributionCookie(jar);
    return;
  }
  jar.set(ATTR_COOKIE, value, ATTR_COOKIE_OPTIONS);
}

export function readAttributionCookie(jar: AttrCookieJar): Attribution {
  return decodeAttributionCookie(jar.get(ATTR_COOKIE)?.value);
}

export function clearAttributionCookie(jar: AttrCookieJar): void {
  jar.set(ATTR_COOKIE, "", { ...ATTR_COOKIE_OPTIONS, maxAge: 0 });
}

export function isRecentlyCreated(createdAt: string | undefined, now = Date.now(), windowMs = NEW_ACCOUNT_MS): boolean {
  if (!createdAt) return false;
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  const age = now - created;
  return age >= -60_000 && age <= windowMs;
}

/**
 * Saves who sent this new account, in a table only the server can write. First touch only: the database keeps the
 * row that is already there. Never throws, because a failed write must not block sign-up.
 */
export async function recordSignupAttribution(userId: string, incoming: { ref?: unknown; utm_source?: unknown } | undefined, method: "email" | "google"): Promise<void> {
  const attr = sanitizeAttribution(incoming);
  if (!attr.ref && !attr.utm_source) return;
  try {
    await db<boolean>("record_signup_attribution", { p_user: userId, p_ref: attr.ref, p_utm_source: attr.utm_source, p_method: method });
  } catch (problem) {
    console.error(problem instanceof Error ? problem.message : "Could not save sign-up attribution");
  }
}

/** The same after "Continue with Google", which also signs in accounts that already existed: those are left alone. */
export async function applySignupAttribution(userId: string, incoming: Attribution): Promise<void> {
  try {
    const attr = sanitizeAttribution(incoming);
    if (!attr.ref && !attr.utm_source) return;
    const { data, error } = await asServer().auth.admin.getUserById(userId);
    if (error || !data.user || !isRecentlyCreated(data.user.created_at)) return;
    await recordSignupAttribution(userId, attr, "google");
  } catch (problem) {
    console.error(problem instanceof Error ? problem.message : "Could not save sign-up attribution");
  }
}

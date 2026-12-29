import type { User } from "@supabase/supabase-js";
import { sanitizeRefCode } from "@/lib/sharePlan";
import { asServer, cookieOptions } from "./supabase";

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

function metadataRecord(user: User): Record<string, unknown> {
  return user.user_metadata && typeof user.user_metadata === "object" ? { ...user.user_metadata } : {};
}

/**
 * Writes landing attribution onto a brand-new account. First touch only: an existing ref is never
 * replaced. Never throws — a failed write must not block sign-in.
 */
export async function applySignupAttribution(userId: string, incoming: Attribution): Promise<void> {
  try {
    const attr = sanitizeAttribution(incoming);
    if (!attr.ref && !attr.utm_source) return;
    const { data, error } = await asServer().auth.admin.getUserById(userId);
    if (error || !data.user) return;
    const user = data.user;
    const meta = metadataRecord(user);
    if (sanitizeAttributionValue(meta.ref)) return;
    if (!isRecentlyCreated(user.created_at)) return;
    const patch: Record<string, string> = {};
    if (attr.ref) patch.ref = attr.ref;
    if (attr.utm_source && !sanitizeAttributionValue(meta.utm_source)) patch.utm_source = attr.utm_source;
    if (!patch.ref && !patch.utm_source) return;
    const { error: writeError } = await asServer().auth.admin.updateUserById(userId, {
      user_metadata: { ...meta, ...patch },
    });
    if (writeError) console.error(writeError.message);
  } catch (problem) {
    console.error(problem instanceof Error ? problem.message : "Could not save sign-up attribution");
  }
}

import { createServerClient } from "@supabase/ssr";
import type { SetAllCookies } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabasePublicKey, supabaseUrl } from "./env";

/**
 * Every connection to Supabase. Only our server talks to it: the sign-in lives in HttpOnly cookies that scripts
 * in the page cannot read, and the secret key never leaves the server.
 */
export const SESSION_COOKIE = "__Host-easylean";
/** Large sign-ins are split over numbered cookies. Our other cookies start with the same name. */
const SESSION_COOKIE_NAME = new RegExp(`^${SESSION_COOKIE}(\\.\\d+)?$`);
/** A sign-in cookie is there. It is not checked, so use this only for which links to show. */
export const hasSessionCookie = (names: readonly string[]): boolean => names.some((name) => SESSION_COOKIE_NAME.test(name));
export const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

export interface CookieStore {
  getAll(): { name: string; value: string }[];
  setAll: SetAllCookies;
}

const limitedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(8_000) });

function settings() {
  const url = supabaseUrl();
  const secret = supabaseKey();
  const open = supabasePublicKey();
  if (!url || !secret || !open) throw new Error("Supabase is not set up");
  return { url, secret, open };
}

/** Supabase limits tries per visitor, so tell it who the visitor is. Otherwise all of them count as our server. */
const forwarded = (ip: string | null | undefined): Record<string, string> => (ip ? { "Sb-Forwarded-For": ip } : {});

/** Signs in and out and keeps the visitor's cookies current. Only for `auth`; data goes through asPerson. */
export function visitorAuth(cookies: CookieStore, ip?: string | null) {
  const { url, secret } = settings();
  return createServerClient(url, secret, {
    cookies,
    cookieOptions: { ...cookieOptions, name: SESSION_COOKIE },
    global: { fetch: limitedFetch, headers: forwarded(ip) },
  }).auth;
}

const plain = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Works with everything. Never use it for what a person may read or change themselves. */
export function asServer(ip?: string | null) {
  const { url, secret } = settings();
  return createClient(url, secret, { auth: plain, global: { fetch: limitedFetch, headers: forwarded(ip) } });
}

/** Works with one person's own rows only: the database checks their sign-in on every row. */
export function asPerson(accessToken: string) {
  const { url, open } = settings();
  return createClient(url, open, { accessToken: async () => accessToken, global: { fetch: limitedFetch } });
}

/** Runs one of the server's functions in supabase/migrations. Throws when the database can't answer. */
export async function db<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await asServer().rpc(name, args);
  if (error) throw new Error(`Database ${name} failed: ${error.message}`);
  return data as T;
}

let google: { on: boolean; until: number } | null = null;
/** Whether "Continue with Google" is switched on in Supabase, so the button never leads nowhere. */
export async function googleOn(): Promise<boolean> {
  if (google && google.until > Date.now()) return google.on;
  try {
    const { url, open } = settings();
    const res = await limitedFetch(`${url}/auth/v1/settings`, { headers: { apikey: open } });
    const on = res.ok && ((await res.json()) as { external?: { google?: boolean } }).external?.google === true;
    google = { on, until: Date.now() + 60_000 };
    return on;
  } catch {
    return google?.on ?? false;
  }
}

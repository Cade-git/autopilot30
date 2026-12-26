import { supabaseKey, supabaseUrl } from "./env";

/** Every call to Supabase. Only the server talks to it: neither the key nor its tokens ever reach the browser. */
async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const url = supabaseUrl();
  const key = supabaseKey();
  if (!url || !key) throw new Error("Supabase is not set up");
  return fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      // Older service_role keys are tokens and also go here. New secret keys must not.
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
}

/** Runs one of the functions in supabase/migrations. Throws when the database can't answer. */
export async function db<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await call("POST", `/rest/v1/rpc/${name}`, args);
  if (!res.ok) throw new Error(`Database ${name} failed: ${res.status}`);
  return (await res.json()) as T;
}

export interface AuthUser {
  id: string;
  email: string;
}
type AuthResult = { user: AuthUser } | { error: string; status: number };

async function auth(method: string, path: string, body?: unknown, ip?: string | null): Promise<AuthResult> {
  // Supabase limits tries per visitor, so tell it who the visitor is. Otherwise all of them count as our server.
  const res = await call(method, `/auth/v1${path}`, body, ip ? { "Sb-Forwarded-For": ip } : {});
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) return { error: String(data?.error_code ?? data?.error ?? "failed"), status: res.status };
  const user = (data?.user ?? data) as Partial<AuthUser> | null;
  return typeof user?.id === "string" && user.email ? { user: { id: user.id, email: user.email } } : { error: "no_user", status: 502 };
}

/** The new account can be used at once: no confirmation email. */
export const createUser = (email: string, password: string) =>
  auth("POST", "/admin/users", { email, password, email_confirm: true });
export const checkPassword = (email: string, password: string, ip: string | null) =>
  auth("POST", "/token?grant_type=password", { email, password }, ip);
export const setPassword = (id: string, password: string) => auth("PUT", `/admin/users/${id}`, { password });

export function googleUrl(returnTo: string, challenge: string): string {
  const query = new URLSearchParams({ provider: "google", redirect_to: returnTo, code_challenge: challenge, code_challenge_method: "s256" });
  return `${supabaseUrl()}/auth/v1/authorize?${query}`;
}
export const redeemGoogleCode = (code: string, verifier: string, ip: string | null) =>
  auth("POST", "/token?grant_type=pkce", { auth_code: code, code_verifier: verifier }, ip);

export async function sendReset(email: string, ip: string | null): Promise<boolean> {
  const res = await call("POST", "/auth/v1/recover", { email }, ip ? { "Sb-Forwarded-For": ip } : {});
  return res.ok;
}
export const redeemReset = (token: string, ip: string | null) =>
  auth("POST", "/verify", { type: "recovery", token_hash: token }, ip);

/** Also deletes the account row and everything logged, which hang off the user. */
export async function deleteUser(id: string): Promise<boolean> {
  const res = await call("DELETE", `/auth/v1/admin/users/${id}`);
  return res.ok || res.status === 404;
}

let google: { on: boolean; until: number } | null = null;
/** Whether "Continue with Google" is switched on in Supabase, so the button never leads nowhere. */
export async function googleOn(): Promise<boolean> {
  if (google && google.until > Date.now()) return google.on;
  try {
    const res = await call("GET", "/auth/v1/settings");
    const on = res.ok && ((await res.json()) as { external?: { google?: boolean } }).external?.google === true;
    google = { on, until: Date.now() + 60_000 };
    return on;
  } catch {
    return google?.on ?? false;
  }
}

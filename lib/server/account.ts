import { createHash, randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { recordSignupAttribution } from "./attribution";
import { recordConsentEventRequired, type ConsentProof } from "./consent";
import { cookiesToForward } from "./renewOnce";
import { network, visitorIp } from "./request";
import { asServer, cookieOptions, db, SESSION_COOKIE, visitorAuth } from "./supabase";
import type { CookieStore } from "./supabase";

/** A row of public.subscriptions, with the address of the account. */
export interface Account {
  user_id: string;
  email: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  livemode: boolean | null;
  plan_interval: string | null;
  status: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancels_at: string | null;
  /** An app store that takes the payments. Missing until migration 115 has run. */
  billing_provider?: "apple" | "google" | null;
  checkout_session_id: string | null;
  checked_at: string | null;
}

async function store(): Promise<CookieStore> {
  const jar = await cookies();
  return {
    getAll: () => jar.getAll(),
    setAll: (all) => {
      try {
        // Only proxy.ts and endSession() may sign somebody out. A renewal that failed here, because the service
        // was busy or a sibling request used the token first, must not take the cookie with it.
        if (!cookiesToForward({ set: all, gone: false }).length) return;
        for (const { name, value, options } of all) jar.set(name, value, options);
      } catch {
        // Pages can't set cookies. proxy.ts has already renewed the sign-in by then.
      }
    },
  };
}
const auth = async (ip?: string | null) => visitorAuth(await store(), ip);

export interface SignedIn {
  account: Account;
  /** Proves to the database who is asking. Never send it to the browser. */
  token: string;
}

/** The account a sign-in token says it is for. Nobody has checked that token yet, so this only decides what to read early. */
function claimedUser(token: string | undefined): string | null {
  try {
    const { sub } = JSON.parse(Buffer.from((token ?? "").split(".")[1] ?? "", "base64url").toString()) as { sub?: unknown };
    return typeof sub === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sub) ? sub : null;
  } catch {
    return null;
  }
}
/** Supabase has answered that there is no sign-in. Anything else, such as "too many requests", says nothing about the person. */
const noSession = (error: { name: string; status?: number }) => error.name === "AuthSessionMissingError" || [400, 401, 403, 404].includes(error.status ?? 0);
const readAccount = (id: string) => db<Account | null>("get_subscription", { p_user: id });

/**
 * Who is signed in, or null. Supabase is asked each time, so a session that was ended stops working at once.
 * "unreachable" when it can't answer, which is not the same as signed out.
 *
 * The account is read while Supabase checks the sign-in, and only used when the check names the same person. `also` can
 * start another read at that moment. Only ever a read: until the check is done, anybody could have written that token.
 */
export async function currentSession(also?: (user: string) => unknown): Promise<SignedIn | null | "unreachable"> {
  if (!(await cookies()).getAll().some((c) => c.name.startsWith(SESSION_COOKIE))) return null;
  try {
    const client = await auth();
    // This may renew the sign-in. When that fails the client forgets it, so the reason has to be looked at here.
    const held = await client.getSession();
    if (held.error) {
      if (noSession(held.error)) return null;
      throw held.error;
    }
    const claimed = claimedUser(held.data.session?.access_token);
    const early = claimed ? readAccount(claimed).then((account) => ({ account }), () => null) : null;
    if (claimed) also?.(claimed);
    const { data, error } = await client.getUser();
    if (error) {
      if (noSession(error)) return null;
      throw error;
    }
    const token = (await client.getSession()).data.session?.access_token;
    const read = data.user.id === claimed ? await early : null;
    const account = read ? read.account : await readAccount(data.user.id);
    return token && account ? { account, token } : null;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the account");
    return "unreachable";
  }
}
export async function currentAccount(): Promise<Account | null | "unreachable"> {
  const session = await currentSession();
  return session && session !== "unreachable" ? session.account : session;
}

/** Null when the account is gone. */
export const updateAccount = (id: string, fields: Partial<Account>) =>
  db<Account | null>("save_subscription", { p_user: id, p_fields: fields });

/** Ends this device's sign-in. The cookies go even when Supabase can't be reached. */
export async function endSession(): Promise<void> {
  try {
    await (await auth()).signOut({ scope: "local" });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Supabase could not be told about a sign-out");
  }
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.startsWith(SESSION_COOKIE)) jar.set(name, "", { ...cookieOptions, maxAge: 0 });
}

export type SignInResult = "ok" | "wrong" | "slow_down";

export async function signIn(email: string, password: string, ip: string | null): Promise<SignInResult> {
  const { error } = await (await auth(ip)).signInWithPassword({ email, password });
  if (!error) return "ok";
  if (error.status === 429) return "slow_down";
  if (error.status === 400) return "wrong";
  throw new Error(`Supabase could not check a password: ${error.code ?? error.message}`);
}

/**
 * Makes an account that can be used at once: no confirmation email, whatever Supabase's setting says. There is no
 * account without a stored agreement: when that can't be saved, the account is taken away again.
 */
export async function signUp(
  email: string,
  password: string,
  ip: string | null,
  consent: ConsentProof,
  attribution?: { ref?: string; utm_source?: string },
): Promise<"ok" | "taken" | "weak"> {
  const { data, error } = await asServer().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") return "taken";
    if (error.code === "weak_password") return "weak";
    throw new Error(`Supabase refused a new account: ${error.code ?? error.message}`);
  }
  try {
    await recordConsentEventRequired(data.user.id, "email", consent);
  } catch (problem) {
    if (!(await deleteUser(data.user.id))) console.error("An account without consent could not be removed. /agree still blocks it.");
    throw problem;
  }
  await recordSignupAttribution(data.user.id, attribution, "email");
  const works = () => signIn(email, password, ip).then((r) => r === "ok", () => false);
  if ((await works()) || (await works())) return "ok";
  // Left behind, the account would answer the next try with "that email is taken".
  if (!(await deleteUser(data.user.id))) console.error("An account that could not sign in could not be removed.");
  throw new Error("The new account could not sign in");
}

/** Supabase ends every session when a password changes, so everyone else is signed out in the same step. */
async function setPassword(user: User, password: string): Promise<"ok" | "weak"> {
  const { error } = await asServer().auth.admin.updateUserById(user.id, { password, app_metadata: { owner_proven: true } });
  if (error?.code === "weak_password") return "weak";
  if (error) throw new Error(`Could not change a password: ${error.code ?? error.message}`);
  return "ok";
}
/** Sets a password and signs in with it. */
async function replacePassword(user: User, password: string, ip: string | null): Promise<"ok" | "weak"> {
  if ((await setPassword(user, password)) === "weak") return "weak";
  if ((await signIn(user.email!, password, ip)) !== "ok") throw new Error("The new password did not work");
  return "ok";
}

export const googleUrl = async (returnTo: string): Promise<string> => {
  const { data, error } = await (await auth()).signInWithOAuth({ provider: "google", options: { redirectTo: returnTo, skipBrowserRedirect: true } });
  if (error || !data.url) throw new Error("Google sign-in could not start");
  return data.url;
};

/**
 * Finishes "Continue with Google". Sign-up does not check who owns an email address, so somebody may have signed
 * up with an address that isn't theirs and be waiting for its owner. Google proves who owns it: the first time, the
 * old password stops working and everyone else is signed out.
 */
export async function signInWithGoogle(code: string, ip: string | null): Promise<string> {
  const client = await auth(ip);
  const { data, error } = await client.exchangeCodeForSession(code);
  if (error) throw new Error(`Google sign-in was refused: ${error.code ?? error.message}`);
  if (data.user.app_metadata.owner_proven === true) return data.user.id;
  // The ending satisfies any password rules set in Supabase.
  const unknown = `${randomBytes(32).toString("base64url")}aA1!`;
  try {
    if ((await replacePassword(data.user, unknown, ip)) !== "ok") throw new Error("Could not retire the old password");
  } catch (problem) {
    await endSession(); // half way: the next try starts over
    throw problem;
  }
  return data.user.id;
}

/** Supabase also says yes for an address without an account, so a no is about the email service, never about the person. */
export async function sendReset(email: string, ip: string | null): Promise<"ok" | "slow_down" | "failed"> {
  const { error } = await asServer(ip).auth.resetPasswordForEmail(email);
  if (!error) return "ok";
  // The code and status say what went wrong without putting the address in the logs.
  console.error(`Supabase refused a password reset email: ${error.code ?? error.name} (${error.status ?? "no status"})`);
  return error.status === 429 ? "slow_down" : "failed";
}
/** The emailed token works once. */
export async function resetPassword(token: string, password: string, ip: string | null): Promise<"ok" | "weak" | "bad_link"> {
  const { data, error } = await asServer(ip).auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error && (error.status ?? 500) >= 500) throw error;
  if (error || !data.user) return "bad_link";
  if ((await setPassword(data.user, password)) === "weak") return "weak";
  try {
    await signIn(data.user.email!, password, ip);
  } catch (problem) {
    // The link is used up and the new password counts, so this is no failure: they sign in with it.
    console.error(problem instanceof Error ? problem.message : "Could not sign in after a password reset");
  }
  return "ok";
}

/** Ends the sign-ins on every other device. This one stays, so a failed deletion can be tried again. */
export async function endOtherSessions(token: string): Promise<void> {
  const { error } = await asServer().auth.admin.signOut(token, "others");
  if (error) console.error(`Could not end the other sign-ins: ${error.message}`);
}

/** Only when Supabase says so in as many words. Any other trouble must never make a device wipe itself. */
export async function accountIsGone(id: string): Promise<boolean> {
  try {
    const { error } = await asServer().auth.admin.getUserById(id);
    return error?.code === "user_not_found";
  } catch {
    return false;
  }
}

/** Also deletes the person's rows and every sign-in that is left, which hang off the user. */
export async function deleteUser(id: string): Promise<boolean> {
  const { error } = await asServer().auth.admin.deleteUser(id);
  return !error || error.status === 404;
}

/** Counted in the database, so all server instances share one count. */
export async function tooMany(name: string, who: string, max: number, seconds: number): Promise<boolean> {
  const key = createHash("sha256").update(`${name}|${who}`).digest("hex");
  return !(await db<boolean>("take_attempt", { p_key: key, p_max: max, p_seconds: seconds }));
}
/**
 * The per-person limit of a signed-in route, counted in the database so every server instance shares it. The count
 * in memory (`tooFast`) runs first and costs nothing; this one is what holds when requests land on many instances.
 * A database that can't answer never turns into an error page here: the count in memory still stands.
 */
export async function tooManyShared(name: string, userId: string | null | undefined, max: number, seconds = 60): Promise<boolean> {
  if (!userId) return false;
  try {
    return await tooMany(`shared-${name}`, userId, max, seconds);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "A shared limit could not be counted");
    return false;
  }
}
export async function tooManyFromVisitor(req: Request, name: string, max: number, seconds: number): Promise<boolean> {
  const ip = visitorIp(req);
  return ip ? tooMany(name, network(ip), max, seconds) : false;
}

export const readEmail = (v: unknown): string | null => {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]{2,}$/.test(email) ? email : null;
};
/** Supabase stores at most 72 bytes of a password. */
export const readPassword = (v: unknown): string | null =>
  typeof v === "string" && v.length >= 8 && Buffer.byteLength(v) <= 72 ? v : null;

/** Where to go after signing in. Only places we know, never an address from the link. */
export const readNext = (v: unknown) => (v === "yearly" || v === "monthly" ? v : null);

export { readReturnPath } from "./gates";

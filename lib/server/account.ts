import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { accessSecret, previousAccessSecret } from "./env";
import { network, visitorIp } from "./request";
import { db, setPassword } from "./supabase";
import type { AuthUser } from "./supabase";

/**
 * Who is signed in. Supabase Auth checks the password or Google account once; after that the browser holds
 * our own signed, HttpOnly cookie naming the account, and the account is read from the database each time.
 */
export const SESSION_COOKIE = "__Host-ap30_session";
const MAX_AGE = 400 * 86_400; // the longest browsers allow
const RENEW_AFTER = 30 * 86_400_000;

export interface Account {
  id: string;
  email: string;
  session_no: number;
  google_linked: boolean;
  stripe_customer: string | null;
  checkout: string | null;
  subscription: string | null;
  billing_plan: string | null;
  subscription_status: string | null;
  period_start: string | null;
  period_end: string | null;
  cancels_at: string | null;
  billing_checked_at: string | null;
}

export const cookieOptions = (maxAge: number) =>
  ({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge }) as const;

const sign = (body: string, secret: string) => createHmac("sha256", secret).update(`session:${body}`).digest();

interface Session {
  id: string;
  /** The account's session number at sign-in. */
  no: number;
  at: number;
}

export function issueSession(id: string, no: number, at = Date.now()): string {
  const secret = accessSecret();
  if (!secret) throw new Error("ACCESS_SECRET is not set");
  const body = Buffer.from(JSON.stringify({ id, no, at })).toString("base64url");
  return `${body}.${sign(body, secret).toString("base64url")}`;
}

export function readSession(value: string | undefined): Session | null {
  if (!value || value.length > 1000) return null;
  const [body, mac, extra] = value.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const given = Buffer.from(mac, "base64url");
  const signedWith = (key: string | null) => {
    if (!key) return false;
    const expected = sign(body, key);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };
  if (!accessSecret() || (!signedWith(accessSecret()) && !signedWith(previousAccessSecret()))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Partial<Session>;
    return typeof s.id === "string" && typeof s.no === "number" && typeof s.at === "number" ? (s as Session) : null;
  } catch {
    return null;
  }
}

/** The signed-in account, or null. "unreachable" when the database can't answer, which is not the same as signed out. */
export async function currentAccount(): Promise<Account | null | "unreachable"> {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  try {
    const account = await db<Account | null>("get_account", { p_id: session.id });
    return account && session.no === account.session_no ? account : null;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the account");
    return "unreachable";
  }
}

const giveSession = async (id: string, no: number) =>
  (await cookies()).set(SESSION_COOKIE, issueSession(id, no), cookieOptions(MAX_AGE));

/** Keeps people who use the app signed in for good. The number stays, so this never revives a session that was ended. */
export async function renewSession(): Promise<void> {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (session && Date.now() - session.at > RENEW_AFTER) await giveSession(session.id, session.no);
}

export async function endSession(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", cookieOptions(0));
}

export const updateAccount = (id: string, fields: Partial<Account>) =>
  db<Account | null>("update_account", { p_id: id, p_fields: fields });

/** Read this before checking a password, and pass it to `signIn`. */
export const sessionOf = (email: string) => db<number>("session_of", { p_email: email });

/**
 * Signs this browser in with a password that was just checked or set. `no` was read before that: if everyone
 * was signed out in the meantime, the password may be the retired one, and this session is worth nothing.
 */
export async function signIn(user: AuthUser, no: number): Promise<void> {
  await db("open_account", { p_id: user.id, p_email: user.email });
  await giveSession(user.id, no);
}

/**
 * Sets a password and signs out every other device. Done before the change, so that a failure half way leaves
 * nobody signed in, and again after it, for anyone who came in with the old password in between.
 */
export async function replacePassword(user: AuthUser, password: string, fields?: Partial<Account>): Promise<"ok" | "weak"> {
  await db("open_account", { p_id: user.id, p_email: user.email });
  await db("end_sessions", { p_id: user.id });
  const changed = await setPassword(user.id, password);
  if ("error" in changed) {
    if (changed.error === "weak_password") return "weak";
    throw new Error(`Could not change a password: ${changed.error}`);
  }
  const no = await db<number>("end_sessions", { p_id: user.id });
  if (fields) await updateAccount(user.id, fields);
  await giveSession(user.id, no);
  return "ok";
}

/**
 * Sign-up does not check who owns an email address, so somebody may have signed up with an address that isn't
 * theirs and be waiting for its owner. Google proves who owns it: the first time, the old password
 * stops working and everyone else is signed out.
 */
export async function signInWithGoogle(user: AuthUser): Promise<void> {
  const account = await db<Account>("open_account", { p_id: user.id, p_email: user.email });
  if (account.google_linked) {
    await giveSession(user.id, account.session_no);
    return;
  }
  // The ending satisfies any password rules set in Supabase.
  const unknown = `${randomBytes(32).toString("base64url")}aA1!`;
  if ((await replacePassword(user, unknown, { google_linked: true })) !== "ok") throw new Error("Could not retire the old password");
}

/** Counted in the database, so all server instances share one count. */
export async function tooMany(name: string, who: string, max: number, seconds: number): Promise<boolean> {
  const key = createHash("sha256").update(`${name}|${who}`).digest("hex");
  return !(await db<boolean>("take_attempt", { p_key: key, p_max: max, p_seconds: seconds }));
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

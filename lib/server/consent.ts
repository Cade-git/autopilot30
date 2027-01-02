import { createHmac, timingSafeEqual } from "node:crypto";
import { CONSENT_VERSION, coversRecipeImport } from "@/lib/consentVersion";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { supabaseKey } from "./env";
import { fail, visitorIp } from "./request";
import { asServer, cookieOptions } from "./supabase";

/** Short-lived proof that the sign-up agreement box was checked before Google redirect. */
export const CONSENT_COOKIE = "__Host-easylean_consent";
export const CONSENT_COOKIE_OPTIONS = { ...cookieOptions, maxAge: 60 * 15 } as const;

export type ConsentMethod = "email" | "google";

function consentSecret(): string | null {
  return supabaseKey();
}

function sign(issuedAt: string, secret: string): string {
  return createHmac("sha256", secret).update(`consent|${CONSENT_VERSION}|${issuedAt}`).digest("base64url");
}

/** Signed together with the current versions, so it can't stand for an older text. */
export function makeConsentCookieValue(now = Date.now()): string | null {
  const secret = consentSecret();
  if (!secret) return null;
  const issuedAt = String(now);
  return `${issuedAt}.${sign(issuedAt, secret)}`;
}

export function consentCookieValid(value: string | undefined, now = Date.now()): boolean {
  const secret = consentSecret();
  if (!value || !secret) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const issuedAt = value.slice(0, dot);
  const given = value.slice(dot + 1);
  const issued = Number(issuedAt);
  if (!Number.isFinite(issued) || issued > now + 60_000 || now - issued > CONSENT_COOKIE_OPTIONS.maxAge * 1000) return false;
  const expected = sign(issuedAt, secret);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** What one account has agreed to. `current` is for today's Terms and Privacy; older rows still count for the rest of the app. */
interface Consent {
  any: boolean;
  current: boolean;
  /** They agreed to the current recipe import text, whatever else changed in the Terms or Privacy Policy since. */
  recipeImport: boolean;
}
const CONSENT_CACHE_MS = 15_000;
const agreed = new Map<string, Consent & { until: number }>();
const asking = new Map<string, Promise<Consent>>();

function remember(userId: string, consent: Consent) {
  if (consent.any) agreed.set(userId, { ...consent, until: Date.now() + CONSENT_CACHE_MS });
  else agreed.delete(userId);
}

export function forgetConsent(userId: string) {
  agreed.delete(userId);
  asking.delete(userId);
}

/** Indexed lookup on consent_events.user_id. */
async function recordedConsent(userId: string): Promise<Consent> {
  const { data, error } = await asServer().from("consent_events").select("terms_version, privacy_version").eq("user_id", userId);
  if (error) throw error;
  const rows = Array.isArray(data) ? data : [];
  return {
    any: rows.length > 0,
    current: rows.some((row) => row.terms_version === TERMS_VERSION && row.privacy_version === PRIVACY_VERSION),
    recipeImport: rows.some((row) => coversRecipeImport(row.terms_version, row.privacy_version)),
  };
}

/**
 * Requests that need it at the same moment share one answer, and a yes is kept for a few seconds. A query error is logged
 * and treated as not consented, so app routes fail closed.
 */
export function readConsent(userId: string): Promise<Consent> {
  const known = agreed.get(userId);
  if (known?.current && known.until > Date.now()) return Promise.resolve(known);
  const already = asking.get(userId);
  if (already) return already;
  const answer: Promise<Consent> = recordedConsent(userId).then(
    (consent) => {
      // Forgotten or replaced while it was being read: somebody has just agreed, or the account is gone.
      if (asking.get(userId) === answer) remember(userId, consent);
      return consent;
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : "Could not read consent");
      return { any: false, current: false, recipeImport: false };
    },
  ).finally(() => {
    if (asking.get(userId) === answer) asking.delete(userId);
  });
  asking.set(userId, answer);
  return answer;
}

export async function hasConsent(userId: string): Promise<boolean> {
  const known = agreed.get(userId);
  return (known && known.until > Date.now()) || (await readConsent(userId)).any;
}

/** 403 consent_required when this signed-in user has no consent row. */
export async function consentDenied(userId: string): Promise<Response | null> {
  return (await hasConsent(userId)) ? null : fail(403, "consent_required");
}

/** Which browser agreed, and from where. The address is only kept as a keyed hash. */
export interface ConsentProof {
  user_agent: string | null;
  ip_hash: string | null;
}
export function hashIp(ip: string | null): string | null {
  const secret = consentSecret();
  return ip && secret ? createHmac("sha256", secret).update(`consent-ip|${ip}`).digest("hex") : null;
}
export const consentProof = (req: Request): ConsentProof => ({
  user_agent: req.headers.get("user-agent")?.slice(0, 400) || null,
  ip_hash: hashIp(visitorIp(req)),
});

/** True when a consent row stores the current server Terms and Privacy versions. */
export const hasCurrentConsent = async (userId: string): Promise<boolean> => (await readConsent(userId)).current;

/** 403 consent_required when this signed-in user has no row for the current Terms and Privacy versions. */
export async function currentConsentDenied(userId: string): Promise<Response | null> {
  return (await hasCurrentConsent(userId)) ? null : fail(403, "consent_required");
}

/** True when they agreed to the current recipe import text, whatever else changed in the Terms or Privacy Policy since. */
export async function hasRecipeImportConsent(userId: string): Promise<boolean> {
  const known = agreed.get(userId);
  return (known && known.until > Date.now() && known.recipeImport) || (await readConsent(userId)).recipeImport;
}

/** 403 consent_required when this signed-in user hasn't agreed to recipe import as it works now. */
export async function recipeImportConsentDenied(userId: string): Promise<Response | null> {
  return (await hasRecipeImportConsent(userId)) ? null : fail(403, "consent_required");
}

/** What the database says when migration 096 has not been applied yet. */
const missingColumn = (error: { code?: string; message?: string }) =>
  error.code === "PGRST204" || error.code === "42703" || /column .* does not exist/i.test(error.message ?? "");

/** True when this was written now, false when it was there already. */
async function writeConsent(
  userId: string,
  method: ConsentMethod,
  proof: ConsentProof,
  options?: { skipIfPresent?: boolean; skipIfCurrent?: boolean },
): Promise<boolean> {
  if (options?.skipIfCurrent || options?.skipIfPresent) {
    const had = await recordedConsent(userId);
    if ((options.skipIfCurrent && had.current) || (options.skipIfPresent && had.any)) {
      remember(userId, had);
      return false;
    }
  }
  const row = { user_id: userId, terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method };
  let { error } = await asServer().from("consent_events").insert({ ...row, ...proof });
  if (error && missingColumn(error)) {
    console.error("Migration 096_consent_proof is missing: consent saved without browser and address");
    ({ error } = await asServer().from("consent_events").insert(row));
  }
  if (error) throw new Error(`Could not record consent: ${error.message}`);
  asking.delete(userId);
  remember(userId, { any: true, current: true, recipeImport: coversRecipeImport(TERMS_VERSION, PRIVACY_VERSION) });
  return true;
}

/**
 * Stores the server Terms and Privacy versions. Never throws: a missing table or write error is logged
 * and sign-up continues.
 */
export async function recordConsentEvent(
  userId: string,
  method: ConsentMethod,
  proof: ConsentProof,
  options?: { skipIfPresent?: boolean; skipIfCurrent?: boolean },
): Promise<void> {
  try {
    await writeConsent(userId, method, proof, options);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not record consent");
  }
}

/** Stores the agreement with the server's Terms and Privacy versions. Throws when it can't: the caller must not go on. */
export async function recordConsentEventRequired(
  userId: string,
  method: ConsentMethod,
  proof: ConsentProof,
  options?: { skipIfPresent?: boolean; skipIfCurrent?: boolean },
): Promise<boolean> {
  return writeConsent(userId, method, proof, options);
}

export async function consentMethodFor(userId: string): Promise<ConsentMethod> {
  try {
    const { data, error } = await asServer().auth.admin.getUserById(userId);
    if (error || !data.user) return "email";
    const providers = [
      data.user.app_metadata?.provider,
      ...(Array.isArray(data.user.app_metadata?.providers) ? data.user.app_metadata.providers : []),
      ...(data.user.identities ?? []).map((identity) => identity.provider),
    ];
    return providers.includes("google") ? "google" : "email";
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the sign-in provider");
    return "email";
  }
}

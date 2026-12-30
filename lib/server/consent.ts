import { createHmac, timingSafeEqual } from "node:crypto";
import { CONSENT_VERSION } from "@/lib/consentVersion";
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

const CONSENT_CACHE_MS = 15_000;
const consentedUntil = new Map<string, number>();
const currentConsentedUntil = new Map<string, number>();

async function alreadyRecorded(userId: string): Promise<boolean> {
  const { data, error } = await asServer().from("consent_events").select("id").eq("user_id", userId).limit(1);
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

async function currentRecorded(userId: string): Promise<boolean> {
  const { data, error } = await asServer()
    .from("consent_events")
    .select("id")
    .eq("user_id", userId)
    .eq("terms_version", TERMS_VERSION)
    .eq("privacy_version", PRIVACY_VERSION)
    .limit(1);
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

function rememberConsent(userId: string) {
  consentedUntil.set(userId, Date.now() + CONSENT_CACHE_MS);
}

function rememberCurrentConsent(userId: string) {
  rememberConsent(userId);
  currentConsentedUntil.set(userId, Date.now() + CONSENT_CACHE_MS);
}

export function forgetConsent(userId: string) {
  consentedUntil.delete(userId);
  currentConsentedUntil.delete(userId);
}

/**
 * Indexed lookup on consent_events.user_id. A query error is logged and treated as not consented
 * so app routes fail closed.
 */
export async function hasConsent(userId: string): Promise<boolean> {
  const until = consentedUntil.get(userId);
  if (until && until > Date.now()) return true;
  try {
    const recorded = await alreadyRecorded(userId);
    if (recorded) rememberConsent(userId);
    else forgetConsent(userId);
    return recorded;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read consent");
    return false;
  }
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

/**
 * True when a consent row stores the current server Terms and Privacy versions.
 * Older rows still count as consented for the rest of the app.
 */
export async function hasCurrentConsent(userId: string): Promise<boolean> {
  const until = currentConsentedUntil.get(userId);
  if (until && until > Date.now()) return true;
  try {
    const recorded = await currentRecorded(userId);
    if (recorded) rememberCurrentConsent(userId);
    else currentConsentedUntil.delete(userId);
    return recorded;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read consent");
    return false;
  }
}

/** 403 consent_required when this signed-in user has no row for the current Terms and Privacy versions. */
export async function currentConsentDenied(userId: string): Promise<Response | null> {
  return (await hasCurrentConsent(userId)) ? null : fail(403, "consent_required");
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
  if (options?.skipIfCurrent && (await currentRecorded(userId))) {
    rememberCurrentConsent(userId);
    return false;
  }
  if (options?.skipIfPresent && (await alreadyRecorded(userId))) {
    rememberConsent(userId);
    return false;
  }
  const row = { user_id: userId, terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method };
  let { error } = await asServer().from("consent_events").insert({ ...row, ...proof });
  if (error && missingColumn(error)) {
    console.error("Migration 096_consent_proof is missing: consent saved without browser and address");
    ({ error } = await asServer().from("consent_events").insert(row));
  }
  if (error) throw new Error(`Could not record consent: ${error.message}`);
  rememberCurrentConsent(userId);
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

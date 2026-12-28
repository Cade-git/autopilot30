import { createHmac, timingSafeEqual } from "node:crypto";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { supabaseKey } from "./env";
import { asServer, cookieOptions } from "./supabase";

/** Short-lived proof that the sign-up agreement box was checked before Google redirect. */
export const CONSENT_COOKIE = "__Host-easylean_consent";
export const CONSENT_COOKIE_OPTIONS = { ...cookieOptions, maxAge: 60 * 15 } as const;

export type ConsentMethod = "email" | "google";

function consentSecret(): string | null {
  return supabaseKey();
}

function sign(issuedAt: string, secret: string): string {
  return createHmac("sha256", secret).update(`consent|${issuedAt}`).digest("base64url");
}

/** Signed value only. Versions are never taken from the browser. */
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

async function alreadyRecorded(userId: string): Promise<boolean> {
  const { data, error } = await asServer().from("consent_events").select("id").eq("user_id", userId).limit(1);
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

/**
 * Stores the server Terms and Privacy versions. Never throws: a missing table or write error is logged
 * and sign-up continues.
 */
export async function recordConsentEvent(userId: string, method: ConsentMethod, options?: { skipIfPresent?: boolean }): Promise<void> {
  try {
    if (options?.skipIfPresent && (await alreadyRecorded(userId))) return;
    const { error } = await asServer().from("consent_events").insert({
      user_id: userId,
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      method,
    });
    if (error) throw error;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not record consent");
  }
}

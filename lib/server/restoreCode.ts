import { createHmac } from "node:crypto";

/**
 * A code that opens a subscription on another device. It is printed on Stripe's invoices and kept
 * with the subscription, so no accounts or email service are needed. 100 secret bits: not guessable.
 * Made from the checkout attempt, so a repeated request asks Stripe for exactly the same thing.
 */
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, which are easy to misread

export const newRestoreCode = (attempt: string, secret: string) =>
  Array.from(createHmac("sha256", secret).update(`restore:${attempt}`).digest().subarray(0, 20), (b) => LETTERS[b % 32]).join("");

/** Forgives case, spaces, dashes and look-alike letters. Null when it cannot be a code. */
export function readRestoreCode(typed: unknown): string | null {
  if (typeof typed !== "string" || typed.length > 100) return null;
  const code = typed.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(code) ? code : null;
}

export const showRestoreCode = (code: string) => code.match(/.{4}/g)!.join("-");

import { randomBytes } from "node:crypto";

/**
 * A code that opens a purchase on another device. It travels on the Stripe receipt and is kept
 * with the payment, so no accounts or email service are needed. 100 random bits: not guessable.
 */
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, which are easy to misread

export const newRestoreCode = () => Array.from(randomBytes(20), (b) => LETTERS[b % 32]).join("");

/** Forgives case, spaces, dashes and look-alike letters. Null when it cannot be a code. */
export function readRestoreCode(typed: unknown): string | null {
  if (typeof typed !== "string" || typed.length > 100) return null;
  const code = typed.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(code) ? code : null;
}

export const showRestoreCode = (code: string) => code.match(/.{4}/g)!.join("-");

import { PRIVACY_VERSION, TERMS_VERSION } from "./legalVersions";

/** The documents somebody agrees to. The page sends it along, so the server knows which text was on the screen. */
export const CONSENT_VERSION = `${TERMS_VERSION}/${PRIVACY_VERSION}`;

/** Why an agreement can't be accepted, or null when it can. */
export function consentProblem(body: Record<string, unknown>): "not_agreed" | "consent_outdated" | null {
  if (body.agreed !== true || typeof body.consentVersion !== "string") return "not_agreed";
  return body.consentVersion === CONSENT_VERSION ? null : "consent_outdated";
}

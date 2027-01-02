import { PRIVACY_VERSION, TERMS_VERSION } from "./legalVersions";

/** The documents somebody agrees to. The page sends it along, so the server knows which text was on the screen. */
export const CONSENT_VERSION = `${TERMS_VERSION}/${PRIVACY_VERSION}`;

/** The first Terms and Privacy Policy that describe recipe import as it works now. Raise it only when that part changes. */
export const RECIPE_IMPORT_CONSENT_VERSION = "2026-12-30.1/2026-12-30.1";

/** "2026-12-29.10" comes after "2026-12-29.3". */
function notBefore(version: string, least: string): boolean {
  const [[day, n], [leastDay, leastN]] = [version, least].map((v) => v.split("."));
  return day === leastDay ? Number(n ?? 0) >= Number(leastN ?? 0) : day > leastDay;
}
/** Whether somebody who agreed to these versions has also agreed to recipe import. Later versions count too. */
export function coversRecipeImport(terms: string, privacy: string): boolean {
  const [leastTerms, leastPrivacy] = RECIPE_IMPORT_CONSENT_VERSION.split("/");
  return notBefore(terms, leastTerms) && notBefore(privacy, leastPrivacy);
}

/** Why an agreement can't be accepted, or null when it can. */
export function consentProblem(body: Record<string, unknown>): "not_agreed" | "consent_outdated" | null {
  if (body.agreed !== true || typeof body.consentVersion !== "string") return "not_agreed";
  return body.consentVersion === CONSENT_VERSION ? null : "consent_outdated";
}

/**
 * Tells two devices at one address apart for the per-minute limit on signed-out pasting. It lives in the open page only:
 * it is never stored, and it is gone when the page is closed.
 */
export const VISIT_HEADER = "x-visit";
export const VISIT_ID = /^[A-Za-z0-9-]{16,64}$/;

let id = "";
export function visitId(): string {
  id ||= typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2, 14)}`;
  return id;
}

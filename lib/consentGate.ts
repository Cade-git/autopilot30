/** Paths a signed-in person may open before a consent row exists. */
const OPEN_WITHOUT_CONSENT = new Set([
  "/",
  "/terms",
  "/privacy",
  "/refunds",
  "/consumer-health-data",
  "/support",
  "/signin",
  "/login",
  "/reset",
  "/agree",
  "/join",
]);

/** After a successful agree, a finished or pending plan opens the original path or Today. An invitation needs no plan. */
export function agreeDestination(input: { hasPlan: boolean; next: string | null }): string {
  if (input.hasPlan || input.next === "/join") return input.next ?? "/today";
  return "/onboarding";
}

export function agreePath(next?: string | null): string {
  if (!next || next === "/agree" || next.startsWith("/agree?")) return "/agree";
  return `/agree?next=${encodeURIComponent(next)}`;
}

/** Demo and film never send anyone to /agree. Unknown consent (offline) does not redirect. */
export function needsConsentRedirect(input: {
  pathname: string;
  signedIn: boolean;
  consented: boolean | null;
  demo: boolean;
  filming: boolean;
}): boolean {
  if (input.demo || input.filming) return false;
  if (!input.signedIn || input.consented !== false) return false;
  const path = (input.pathname.split("?")[0] ?? "").replace(/\/$/, "") || "/";
  if (OPEN_WITHOUT_CONSENT.has(path) || path.startsWith("/agree/")) return false;
  if (path === "/demo" || path.startsWith("/demo/") || path === "/film" || path.startsWith("/film/")) return false;
  return true;
}

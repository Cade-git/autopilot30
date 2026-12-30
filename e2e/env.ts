/** Shared env helpers for the signed-out smoke suite. Never log secret values. */

export const FINE_PRINT = "For adults 18 and older. General wellness guidance, not medical advice.";

export const SKIP_PROTECTED_PREVIEW =
  "Skipping smoke: this URL is not easylean.app and VERCEL_AUTOMATION_BYPASS_SECRET is not set. Preview deployments are protected by Vercel Authentication. Add the Protection Bypass for Automation secret, or point SMOKE_BASE_URL at https://easylean.app.";

export function smokeBaseUrl(): string {
  const raw = process.env.SMOKE_BASE_URL?.trim();
  if (!raw) {
    throw new Error("SMOKE_BASE_URL is required. Example: SMOKE_BASE_URL=https://easylean.app npm run smoke");
  }
  return raw.replace(/\/$/, "");
}

export function hostnameOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

/** Production custom domains that are not behind Vercel Authentication. */
export function isPublicProductionUrl(url: string): boolean {
  const host = hostnameOf(url);
  return host === "easylean.app" || host.endsWith(".easylean.app");
}

export function bypassSecret(): string | undefined {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  return secret || undefined;
}

export function shouldSkipProtectedPreview(): boolean {
  const base = process.env.SMOKE_BASE_URL?.trim();
  if (!base) return false;
  if (bypassSecret()) return false;
  return !isPublicProductionUrl(base);
}

export function bypassHeaders(): Record<string, string> {
  const secret = bypassSecret();
  if (!secret) return {};
  return {
    "x-vercel-protection-bypass": secret,
    "x-vercel-set-bypass-cookie": "true",
  };
}

/** Shared env helpers for the signed-out smoke suite. Never log secret values. */

export const FINE_PRINT = "For adults 18 and older. General wellness guidance, not medical advice.";

export const SKIP_PROTECTED_PREVIEW =
  "Skipping smoke: this URL is a protected preview and VERCEL_AUTOMATION_BYPASS_SECRET is not set. Add the Protection Bypass for Automation secret, or point SMOKE_BASE_URL at https://easylean.app.";

const PUBLIC_HOSTS = new Set(["easylean.app", "www.easylean.app"]);

export function smokeBaseUrl(): string {
  const raw = process.env.SMOKE_BASE_URL?.trim();
  if (!raw) {
    throw new Error("SMOKE_BASE_URL is required. Example: SMOKE_BASE_URL=https://easylean.app npm run smoke");
  }
  const url = raw.replace(/\/$/, "");
  assertAllowedSmokeUrl(url);
  return url;
}

export function hostnameOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

export function originOf(url: string): string {
  return new URL(url).origin;
}

/** Hosts this suite may hit. Anything else fails before a browser starts. */
export function isAllowedSmokeHost(host: string): boolean {
  const name = host.toLowerCase();
  if (PUBLIC_HOSTS.has(name)) return true;
  if (name.endsWith("-cade-gits-projects.vercel.app")) return true;
  if (/^autopilot30-[a-z0-9-]+\.vercel\.app$/.test(name)) return true;
  return false;
}

export function assertAllowedSmokeUrl(url: string): void {
  let host: string;
  try {
    host = hostnameOf(url);
  } catch {
    throw new Error(`SMOKE_BASE_URL is not a valid URL: ${url}`);
  }
  if (!isAllowedSmokeHost(host)) {
    throw new Error(
      `Refusing to smoke ${host}. Allowed hosts: easylean.app, www.easylean.app, *-cade-gits-projects.vercel.app, autopilot30-*.vercel.app.`,
    );
  }
}

/** Production custom domains that are not behind Vercel Authentication. */
export function isPublicProductionUrl(url: string): boolean {
  return PUBLIC_HOSTS.has(hostnameOf(url));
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

export function shouldAttachBypass(requestUrl: string, base = smokeBaseUrl()): boolean {
  if (!bypassSecret()) return false;
  try {
    return originOf(requestUrl) === originOf(base);
  } catch {
    return false;
  }
}

export function headersForUrl(requestUrl: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers = { ...extra };
  delete headers["x-vercel-protection-bypass"];
  delete headers["x-vercel-set-bypass-cookie"];
  if (shouldAttachBypass(requestUrl)) Object.assign(headers, bypassHeaders());
  return headers;
}

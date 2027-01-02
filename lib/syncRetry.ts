/** Transient sync failures retry after this delay, then again on the next change or reconnect. */
export const SYNC_RETRY_MS = 4000;
export const RATE_LIMIT_RETRY_MIN_MS = 2000;
export const RATE_LIMIT_RETRY_MAX_MS = 30_000;

export function isTransientSyncFailure(answer: unknown): boolean {
  return answer === "later" || (typeof answer === "object" && answer !== null && "later" in answer);
}

export function parseRetryAfterMs(header: string | null | undefined, now = Date.now()): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, RATE_LIMIT_RETRY_MAX_MS);
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.min(Math.max(date - now, 0), RATE_LIMIT_RETRY_MAX_MS);
}

/** 429 backoff: Retry-After when present, otherwise 2s, 4s, 8s, ... up to 30s. */
export function rateLimitRetryMs(attempt: number, retryAfterHeader?: string | null, now = Date.now()): number {
  const fromHeader = parseRetryAfterMs(retryAfterHeader, now);
  if (fromHeader !== null) return fromHeader;
  return Math.min(RATE_LIMIT_RETRY_MIN_MS * 2 ** Math.max(attempt, 0), RATE_LIMIT_RETRY_MAX_MS);
}

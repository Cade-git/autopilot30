/** A cookie as the sign-in library hands it over to be set. */
export interface RenewedCookie {
  name: string;
  value: string;
  options?: Record<string, unknown>;
}

export interface Renewal {
  /** Everything the library asked to set while renewing. */
  set: RenewedCookie[];
  /** The sign-in service said this sign-in is over for good, not just that it couldn't answer. */
  gone: boolean;
}

/** How long requests that still carry the old cookie are handed the renewal that already happened. */
const REUSE_MS = 15_000;
/** After a renewal that failed without a verdict, how long before the service is asked again. */
const BACKOFF_MS = 10_000;
const MAX_KEYS = 5_000;

const inFlight = new Map<string, Promise<RenewedCookie[]>>();
const recent = new Map<string, { cookies: RenewedCookie[]; until: number }>();

const isRemoval = (cookie: RenewedCookie) => cookie.value === "" || cookie.options?.maxAge === 0;

/**
 * What of a renewal may reach the browser. A renewal that only removes cookies signs the person out, and that is
 * only right when the service said the sign-in is over. When it merely failed (busy, rate limited, or another
 * request used the token a moment earlier) the cookie is left alone: the next request can still renew it.
 */
export function cookiesToForward({ set, gone }: Renewal): RenewedCookie[] {
  return gone || set.some((cookie) => !isRemoval(cookie)) ? set : [];
}

function tidy(now: number) {
  for (const [key, entry] of recent) if (entry.until <= now) recent.delete(key);
  // Far more than one server ever holds. Oldest first, so the newest renewals stay shared.
  for (const key of recent.keys()) {
    if (recent.size <= MAX_KEYS) break;
    recent.delete(key);
  }
}

/**
 * Renews one sign-in once. An app that is reopened after an hour sends a burst of requests that all carry the same
 * expired cookie. Each of them used to renew it on its own, and whichever answered last decided the cookie, so a
 * single loser could sign the person out. Here the first request renews, the others wait for it, and requests that
 * arrive just after with the old cookie get the same answer.
 *
 * `key` identifies the cookie as the browser sent it. It shares nothing across server instances, which is why
 * `cookiesToForward` also holds on its own.
 */
export function renewOnce(key: string, renew: () => Promise<Renewal>, now: () => number = Date.now): Promise<RenewedCookie[]> {
  const known = recent.get(key);
  if (known && known.until > now()) return Promise.resolve(known.cookies);
  const running = inFlight.get(key);
  if (running) return running;
  const run = renew()
    .then((renewal) => {
      const cookies = cookiesToForward(renewal);
      const failed = renewal.set.length > 0 && cookies.length === 0;
      // Nothing set at all: the sign-in was still fresh, and nothing is worth remembering.
      if (cookies.length > 0 || failed) {
        tidy(now());
        recent.set(key, { cookies, until: now() + (failed ? BACKOFF_MS : REUSE_MS) });
      }
      return cookies;
    })
    .catch(() => [] as RenewedCookie[])
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, run);
  return run;
}

/** For tests. */
export function forgetRenewals() {
  inFlight.clear();
  recent.clear();
}

/**
 * Error codes that mean this cookie can never be renewed again. A sibling request that used the token a moment
 * earlier does not get "already used": the service answers it with the same new sign-in for ten seconds. After
 * that the cookie is dead, and keeping it would leave somebody looking signed out with no way to recover.
 */
const OVER = new Set(["refresh_token_already_used", "refresh_token_not_found", "session_not_found", "session_expired", "user_not_found", "user_banned"]);
export const signInIsOver = (error: { code?: unknown } | null | undefined): boolean => typeof error?.code === "string" && OVER.has(error.code);

/** Files anybody may have. They are never a reason to renew a sign-in. */
export const isPublicFile = (pathname: string): boolean =>
  !pathname.startsWith("/api/") && /\.(?:webp|png|jpe?g|gif|svg|ico|avif|json|webmanifest|js|css|txt|xml|woff2?|map)$/i.test(pathname);

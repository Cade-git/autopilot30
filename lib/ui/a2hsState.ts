/**
 * The Home Screen offers, on this device only: at most two, six days apart. Nothing here goes to the account or a server.
 * The person's own taps on "Add to Home Screen" are not offers and are never limited.
 */
export const A2HS_STATE_KEY = "easylean:a2hs:state";
export const A2HS_SESSION_KEY = "easylean:a2hs:session";
export const A2HS_INSTALLED_KEY = "easylean:a2hs:installed";
export const A2HS_WELCOME_KEY = "easylean:a2hs:welcome";
export const RETRY_MS = 144 * 60 * 60 * 1000;

export interface OfferState {
  v: 1;
  offers: number;
  dismissals: number;
  /** The offer that is open, which belongs to one session. */
  active: string | null;
  shownAt: number | null;
  retryAt: number | null;
  stopped: boolean;
}

export const NO_OFFERS: OfferState = { v: 1, offers: 0, dismissals: 0, active: null, shownAt: null, retryAt: null, stopped: false };

/** Somebody who closed the old banner gets one offer of the new guide, and everybody else two. */
export const offerLimit = (closedOldBanner: boolean): number => (closedOldBanner ? 1 : 2);

const count = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
const time = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

export function parseOffers(saved: string | null): OfferState {
  try {
    const value = JSON.parse(saved ?? "null") as Partial<OfferState> | null;
    if (!value || value.v !== 1) return NO_OFFERS;
    return {
      v: 1, offers: count(value.offers), dismissals: count(value.dismissals), active: typeof value.active === "string" ? value.active : null,
      shownAt: time(value.shownAt), retryAt: time(value.retryAt), stopped: value.stopped === true,
    };
  } catch {
    return NO_OFFERS;
  }
}

/** An offer nobody answered ends with its session. The next one is counted from when it was seen. */
export function expireOffer(state: OfferState, session: string | null, limit: number): OfferState {
  if (!state.active || state.active === session) return state;
  return { ...state, active: null, retryAt: (state.shownAt ?? 0) + RETRY_MS, stopped: state.stopped || state.offers >= limit };
}

/** Whether the card may be on screen now: the offer of this session, or a new one. */
export function offerDue(state: OfferState, session: string | null, now: number, limit: number): boolean {
  if (state.stopped) return false;
  if (state.active && state.active === session) return true;
  const next = expireOffer(state, session, limit);
  return !next.stopped && next.offers < limit && (next.retryAt === null || now >= next.retryAt);
}

/** The card has really been seen. Seeing it again in the same session is the same offer. */
export function offerSeen(state: OfferState, session: string, now: number): OfferState {
  if (state.active === session) return state;
  return { ...state, offers: state.offers + 1, active: session, shownAt: now, retryAt: null };
}

/** "Not now", a close button or "Done". One that was closed before it counted as seen counts now. */
export function offerEnded(state: OfferState, session: string, now: number, limit: number, dismissed: boolean): OfferState {
  const seen = offerSeen(state, session, now);
  return { ...seen, active: null, dismissals: seen.dismissals + (dismissed ? 1 : 0), retryAt: now + RETRY_MS, stopped: seen.offers >= limit };
}

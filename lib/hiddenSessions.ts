/** Where the hidden demo and filming sessions keep themselves, and how to leave them. Without imports: the landing page loads it. */
export const DEMO_SESSION_KEY = "autopilot30:demo";
/** Isolated from the real account copy in `STORAGE_KEY`, so quiz answers never leak into production data. */
export const DEMO_STORAGE_KEY = "autopilot30:demo-state";
/** Tab-only flag so filming stays on after `?film=1` is stripped from the URL. */
export const FILMING_SESSION_KEY = "autopilot30:filming";
/** Isolated from the real account copy in `STORAGE_KEY`. */
export const FILMING_STORAGE_KEY = "autopilot30:filming-state";

function leave(sessionKey: string, storageKey: string): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(sessionKey);
    localStorage.removeItem(storageKey);
  } catch {
    // Storage blocked: nothing to clear.
  }
}
export const stopDemoSession = () => leave(DEMO_SESSION_KEY, DEMO_STORAGE_KEY);
export const stopFilmingSession = () => leave(FILMING_SESSION_KEY, FILMING_STORAGE_KEY);

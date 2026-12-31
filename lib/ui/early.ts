import { LIBRARY_KEY, STORAGE_KEY } from "../config";

/**
 * On a phone without a saved copy the app needs the meals and who is signed in before it can draw anything, and it would
 * only ask once all of its code is there. This asks from <head> instead, while the code is still coming.
 * A phone that has its copy opens from that, and nothing is asked for early.
 */
export type Early = "library" | "access";

const FRESH_MS = 20_000;

export const EARLY_SCRIPT =
  `try{var g=function(u,o){return fetch(u,o).catch(function(){return null})},e={};` +
  `if(/^\\/(today|meals|groceries|progress|settings)$/.test(location.pathname)&&!/[?&](demo|film)=/.test(location.search)&&!sessionStorage.getItem("autopilot30:demo")&&!sessionStorage.getItem("autopilot30:filming")){` +
  `if(!localStorage.getItem("${LIBRARY_KEY}"))e.library=g("/api/library");` +
  `if(!localStorage.getItem("${STORAGE_KEY}"))e.access=g("/api/access",{cache:"no-store"});window.__early=e}}catch(e){}`;

/** The answer that was asked for from <head>, once. null when there is none, it is too old to trust, or it failed. */
export async function takeEarly(what: Early): Promise<Response | null> {
  const asked = typeof window === "undefined" ? undefined : (window as { __early?: Partial<Record<Early, Promise<Response | null>>> }).__early;
  const answer = asked?.[what];
  if (!asked || !answer) return null;
  delete asked[what];
  if (performance.now() > FRESH_MS) return null;
  const response = await answer;
  return response?.ok ? response : null;
}

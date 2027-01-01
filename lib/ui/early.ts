import { LIBRARY_KEY, STORAGE_KEY } from "../config";

/**
 * Before the app draws anybody's plan it needs to know who is signed in, and on a phone without a saved copy it needs the
 * meals too. It would only ask once all of its code is there. This asks from <head> instead, while the code is still coming.
 * Without a connection nothing is asked, and the saved plan opens at once.
 *
 * `device` is the account whose copy is here, read from the end of that copy without parsing all of it. `mine` tells the
 * photo script (./openingScript.ts) whether that is still the one who is signed in, from a header: reading the body takes
 * another turn of a page that is busy starting. When the server doesn't say, the app asks
 * once more, and the photo waits for that like everything else.
 */
export type Early = "library" | "access";

const FRESH_MS = 20_000;

export const EARLY_SCRIPT =
  `try{var g=function(u,o){return fetch(u,o).catch(function(){return null})},e={};` +
  `if(/^\\/(today|meals|meals\\/import|groceries|progress|settings)$/.test(location.pathname)&&!/[?&](demo|film)=/.test(location.search)&&!sessionStorage.getItem("autopilot30:demo")&&!sessionStorage.getItem("autopilot30:filming")){` +
  `if(!localStorage.getItem("${LIBRARY_KEY}"))e.library=g("/api/library");` +
  `var s=localStorage.getItem("${STORAGE_KEY}")||"",i=s.lastIndexOf('"sync":{"user":"'),w=i<0?"":s.slice(i+16,s.indexOf('"',i+16));` +
  `if(navigator.onLine!==false){e.device=w;e.access=g("/api/access",{cache:"no-store",headers:w?{"X-Device-User":w}:{}});` +
  `if(w)e.mine=e.access.then(function(r){return!!r&&r.ok&&r.headers.get("X-User")===w})}` +
  `window.__early=e}}catch(e){}`;

/**
 * The answer that was asked for from <head>, once. null when there is none, it is too old to trust, it failed, or it was
 * asked about another account's copy than the one that is here now.
 */
export async function takeEarly(what: Early, device?: string | null): Promise<Response | null> {
  const asked = typeof window === "undefined" ? undefined : (window as { __early?: Partial<Record<Early, Promise<Response | null>>> & { device?: string } }).__early;
  const answer = asked?.[what];
  if (!asked || !answer) return null;
  if (what === "access" && (asked.device ?? "") !== (device ?? "")) return null;
  delete asked[what];
  if (performance.now() > FRESH_MS) return null;
  const response = await answer;
  return response?.ok ? response : null;
}

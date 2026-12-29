import { REF_STORAGE_KEY, sanitizeRefCode } from "./sharePlan";

/** Same allowlist and length rule as RefCapture. */
export const UTM_SOURCE_STORAGE_KEY = "easylean:utm_source";

export function sanitizeHeadParam(raw: string | null | undefined): string | null {
  return sanitizeRefCode(raw);
}

export function readStoredUtmSource(
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): string | null {
  if (!storage) return null;
  try {
    return sanitizeHeadParam(storage.getItem(UTM_SOURCE_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Runs in <head> before any bundle. Keep this a few hundred bytes, with no imports. */
export const REF_HEAD_CAPTURE_SCRIPT =
  'try{var p=new URLSearchParams(location.search),k=/^[a-zA-Z0-9_-]{1,64}$/,s=function(n,key){var v=p.get(n);if(!v)return;v=v.trim();if(k.test(v))localStorage.setItem(key,v)};s("ref","easylean:ref");s("utm_source","easylean:utm_source")}catch(e){}';

export function captureHeadParams(
  search: string,
  storage: Pick<Storage, "setItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): { ref: string | null; utmSource: string | null } {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const ref = sanitizeHeadParam(params.get("ref"));
  const utmSource = sanitizeHeadParam(params.get("utm_source"));
  if (!storage) return { ref, utmSource };
  try {
    if (ref) storage.setItem(REF_STORAGE_KEY, ref);
    if (utmSource) storage.setItem(UTM_SOURCE_STORAGE_KEY, utmSource);
  } catch {
    // Private mode: never throw.
  }
  return { ref, utmSource };
}

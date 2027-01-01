import { DEMO_SESSION_KEY, DEMO_STORAGE_KEY, stopDemoSession } from "./hiddenSessions";
import { isDemo, isFilming } from "./demo";
import { upgradeSavedState } from "./legacyState";
import { emptyState } from "./state";
import { hydrateState } from "./stateHydrate";
import { isAppState } from "./storage/validate";
import type { AppState } from "./types";

export { DEMO_SESSION_KEY, DEMO_STORAGE_KEY, stopDemoSession };

const paramsOf = (search: string) => new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

export function demoQueryOpen(search = typeof window === "undefined" ? "" : window.location.search): boolean {
  return paramsOf(search).get("demo") === "1";
}

export function demoPathOpen(pathname = typeof window === "undefined" ? "" : window.location.pathname): boolean {
  return pathname === "/demo" || pathname.startsWith("/demo/");
}

/** Opening `/demo` starts a fresh quiz. Nested demo routes keep the in-progress session. */
export function demoEntryReset(pathname = typeof window === "undefined" ? "" : window.location.pathname): boolean {
  return pathname === "/demo";
}

export function demoSessionActive(): boolean {
  if (typeof window === "undefined") return false;
  if (demoQueryOpen() || demoPathOpen()) return true;
  try {
    return sessionStorage.getItem(DEMO_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function startDemoSession(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(DEMO_SESSION_KEY, "1");
  } catch {
    // Private mode: the path still opens the demo for this load.
  }
}

export function emptyDemoState(): AppState {
  return emptyState();
}

export function loadDemoState(): AppState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    const state = upgradeSavedState(JSON.parse(raw));
    if (!isAppState(state) || isFilming(state) || isDemo(state)) return null;
    return hydrateState({ ...emptyState(), ...state });
  } catch {
    return null;
  }
}

export function saveDemoState(state: AppState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or full quota: keep running in memory.
  }
}

/** Fresh quiz when `/demo` opens, otherwise the in-progress local copy. */
export function bootDemoState(reset: boolean): AppState {
  if (!reset) {
    const saved = loadDemoState();
    if (saved) return saved;
  }
  return emptyDemoState();
}

/** Drop `?demo=1` after entry so the address bar stays a normal demo URL. */
export function stripDemoQuery(): void {
  if (typeof window === "undefined" || !demoQueryOpen()) return;
  const url = new URL(window.location.href);
  url.searchParams.delete("demo");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", next);
}

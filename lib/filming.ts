import { isFilming } from "./demo";
import { createFilmingState } from "./demoSeed";
import { normalizeFavoriteMealIds } from "./logic/favorites";
import { currentDayNumber } from "./plan";
import { emptyState } from "./state";
import { isAppState } from "./storage/validate";
import type { AppState } from "./types";

/** Tab-only flag so filming stays on after `?film=1` is stripped from the URL. */
export const FILMING_SESSION_KEY = "autopilot30:filming";
/** Isolated from the real account copy in `STORAGE_KEY`. */
export const FILMING_STORAGE_KEY = "autopilot30:filming-state";

export function filmingQueryOpen(search = typeof window === "undefined" ? "" : window.location.search): boolean {
  return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("film") === "1";
}

export function filmingPathOpen(pathname = typeof window === "undefined" ? "" : window.location.pathname): boolean {
  return pathname === "/film";
}

export function filmingSessionActive(): boolean {
  if (typeof window === "undefined") return false;
  if (filmingQueryOpen() || filmingPathOpen()) return true;
  try {
    return sessionStorage.getItem(FILMING_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function startFilmingSession(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(FILMING_SESSION_KEY, "1");
  } catch {
    // Private mode: the query string still opens filming for this load.
  }
}

export function stopFilmingSession(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(FILMING_SESSION_KEY);
    localStorage.removeItem(FILMING_STORAGE_KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
}

export function loadFilmingState(): AppState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FILMING_STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as unknown;
    if (!isAppState(state) || !isFilming(state)) return null;
    const merged = { ...emptyState(), ...state };
    return { ...merged, favoriteMealIds: normalizeFavoriteMealIds(merged.favoriteMealIds) };
  } catch {
    return null;
  }
}

export function saveFilmingState(state: AppState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FILMING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or full quota: keep running in memory.
  }
}

/** Fresh Day 12 take when `?film=1` opens, otherwise the in-progress local copy. */
export function bootFilmingState(today: string, reset: boolean): AppState {
  if (!reset) {
    const saved = loadFilmingState();
    if (saved?.profile && currentDayNumber(saved.profile.startDate, today) === 12) return saved;
  }
  return createFilmingState(today);
}

/** Drop `?film=1` after entry so the address bar stays a normal app URL. */
export function stripFilmingQuery(): void {
  if (typeof window === "undefined" || !filmingQueryOpen()) return;
  const url = new URL(window.location.href);
  url.searchParams.delete("film");
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", next);
}

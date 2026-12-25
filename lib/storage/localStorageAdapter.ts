import { STORAGE_KEY } from "../config";
import { emptyState } from "../state";
import type { StorageAdapter } from "./StorageAdapter";
import { isAppState } from "./validate";

const SET_ASIDE_KEY = `${STORAGE_KEY}:set-aside`;

export const localStorageAdapter: StorageAdapter = {
  load() {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      // Fields added since the data was saved get their defaults.
      if (isAppState(parsed)) return { ...emptyState(), ...parsed };
    } catch {
      // Corrupt JSON or blocked storage: fall through and start fresh.
    }
    this.clear();
    return null;
  },
  save(state) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private mode or full quota: keep running in memory.
    }
  },
  clear() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is blocked, so there is nothing to clear.
    }
  },
  setAside() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) window.localStorage.setItem(SET_ASIDE_KEY, raw);
    } catch {
      // Nothing was saved, so there is nothing to protect.
    }
  },
  takeBack() {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(SET_ASIDE_KEY) ?? "null");
      window.localStorage.removeItem(SET_ASIDE_KEY);
      return isAppState(parsed) ? { ...emptyState(), ...parsed } : null;
    } catch {
      return null;
    }
  },
};

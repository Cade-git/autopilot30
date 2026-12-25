import { STORAGE_KEY, STORAGE_VERSION } from "../config";
import { emptyState } from "../state";
import type { AppState } from "../types";
import type { StorageAdapter } from "./StorageAdapter";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function isAppState(v: unknown): v is AppState {
  return (
    isRecord(v) &&
    v.version === STORAGE_VERSION &&
    Array.isArray(v.plan) &&
    isRecord(v.logs) &&
    isRecord(v.groceryChecks) &&
    isRecord(v.settings) &&
    // A profile is only usable together with its targets and plan.
    (v.profile === null || (isRecord(v.profile) && isRecord(v.targets) && v.plan.length > 0))
  );
}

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
};

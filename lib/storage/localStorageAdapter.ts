import { cleanCooked, markBatches, rememberCooked } from "../batch";
import { STORAGE_KEY } from "../config";
import { clearFoodPrefPlanPending } from "../logic/foodPrefPlan";
import { upgradeSavedState } from "../legacyState";
import { emptyState } from "../state";
import { hydrateState } from "../stateHydrate";
import type { Saved, StorageAdapter, SyncMark } from "./StorageAdapter";
import { isAppState } from "./validate";

const isMark = (v: unknown): v is SyncMark => {
  const m = v as Partial<SyncMark> | null;
  return typeof m?.user === "string" && Number.isSafeInteger(m.rev) && typeof m.saved === "object" && m.saved !== null;
};

/** A time that can't be read is left out. It must never cost the mark, which says whose copy this is. */
const cleanMark = ({ lastSyncedAt, ...mark }: SyncMark): SyncMark =>
  typeof lastSyncedAt === "string" && !Number.isNaN(Date.parse(lastSyncedAt)) ? { ...mark, lastSyncedAt } : mark;

/** A saved copy as `save` wrote it. Null when it is corrupt or no longer valid. */
export function readSaved(raw: string): Saved | null {
  try {
    const { sync, ...stored } = JSON.parse(raw) as { sync?: unknown };
    const state = upgradeSavedState(stored);
    // Fields added since the data was saved get their defaults.
    if (!isAppState(state)) return null;
    // A leftover saved without the dinner it came from, or too long after it, loses its badge here.
    const { cooked: saved, ...rest } = state;
    const cooked = rememberCooked(state.plan, cleanCooked(saved));
    return { state: hydrateState({ ...emptyState(), ...rest, ...(cooked && { cooked }), plan: markBatches(state.plan, cooked) }), sync: isMark(sync) ? cleanMark(sync) : null };
  } catch {
    return null; // corrupt
  }
}

/** Holds a saved copy that could not be read, so a fault in the app never destroys somebody's only copy. */
export const UNREADABLE_KEY = "easylean:unreadable";

export const localStorageAdapter: StorageAdapter = {
  load() {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const saved = readSaved(raw);
      if (saved) return saved;
      console.error("The saved plan on this device could not be read. A copy was kept.");
      window.localStorage.removeItem(STORAGE_KEY); // room for the copy
      window.localStorage.setItem(UNREADABLE_KEY, raw);
    } catch {
      // Blocked storage: fall through and start fresh.
    }
    this.clear();
    return null;
  },
  save({ state, sync }: Saved) {
    if (typeof window === "undefined") return;
    try {
      // Together in one item, so another tab can never see one without the other.
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, sync }));
    } catch {
      // Private mode or full quota: keep running in memory.
    }
  },
  clear() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      clearFoodPrefPlanPending();
    } catch {
      // Storage is blocked, so there is nothing to clear.
    }
  },
  watch(changed) {
    const listen = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_KEY) changed(e.key && e.newValue ? readSaved(e.newValue) : null);
    };
    window.addEventListener("storage", listen);
    return () => window.removeEventListener("storage", listen);
  },
};

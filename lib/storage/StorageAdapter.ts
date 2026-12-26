import type { Edits, Entries } from "../sync";
import type { AppState } from "../types";

/** What the account's copy on the server is known to hold, so changes made offline can be told apart. */
export interface SyncMark {
  user: string;
  rev: number;
  saved: Entries;
  edits?: Edits; // when the values not sent yet were changed
  clock?: number; // the latest time heard from the server
  syncedAt?: string;
}

export interface Saved {
  state: AppState;
  sync: SyncMark | null;
}

/** The copy on this device: it makes the app open at once and work offline. */
export interface StorageAdapter {
  load(): Saved | null;
  save(saved: Saved): void;
  clear(): void;
  /** Reports what other tabs save, or null when they clear it. Returns a way to stop. */
  watch(changed: (saved: Saved | null) => void): () => void;
}

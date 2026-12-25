import type { AppState } from "../types";

export interface StorageAdapter {
  load(): AppState | null;
  save(state: AppState): void;
  clear(): void;
  /** Keeps a copy of a real plan while its owner looks at the demo. */
  setAside(): void;
  takeBack(): AppState | null;
}

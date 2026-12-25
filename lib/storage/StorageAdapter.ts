import type { AppState } from "../types";

export interface StorageAdapter {
  load(): AppState | null;
  save(state: AppState): void;
  clear(): void;
}

import { isEntry } from "./storage/validate";
import type { Entries } from "./sync";

/** Keep only entries the server will accept. One bad key must not block the rest of the batch. */
export function sendableChanges(changes: Entries, log: (message: string) => void = console.error): Entries {
  const out: Entries = {};
  for (const [key, value] of Object.entries(changes)) {
    if (isEntry(key, value)) out[key] = value;
    else log(`sync skipped invalid entry ${key}`);
  }
  return out;
}

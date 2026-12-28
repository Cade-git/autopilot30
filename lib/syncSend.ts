import { isEntry } from "./storage/validate";
import { changesSince, toEntries } from "./sync";
import type { Entries } from "./sync";
import type { AppState } from "./types";

const unsure = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v) && (v as { unsure?: unknown }).unsure === true;

/** Keep only entries the server will accept. One bad key must not block the rest of the batch. */
export function sendableChanges(changes: Entries, log: (message: string) => void = console.error): Entries {
  const out: Entries = {};
  for (const [key, value] of Object.entries(changes)) {
    if (isEntry(key, value)) out[key] = value;
    else log(`sync skipped invalid entry ${key}`);
  }
  return out;
}

/** Drop keys the client would never upload, including ones already stuck as unsure. */
export function dropUnsendableSaved(saved: Entries, now: Entries, log: (message: string) => void = console.error): Entries {
  const next = { ...saved };
  const pending = changesSince(saved, now);
  for (const [key, value] of Object.entries(pending)) {
    if (isEntry(key, value)) continue;
    log(`sync skipped invalid entry ${key}`);
    delete next[key];
  }
  for (const [key, value] of Object.entries(next)) {
    if (!unsure(value)) continue;
    const local = key in now ? now[key] : null;
    if (isEntry(key, local)) continue;
    log(`sync skipped invalid entry ${key}`);
    delete next[key];
  }
  return next;
}

/** True when a sendable change is still waiting. Keys the client would never upload do not count. */
export function hasPendingSync(saved: Entries, state: AppState): boolean {
  const now = toEntries(state);
  if (Object.keys(sendableChanges(changesSince(saved, now), () => {})).length) return true;
  return Object.entries(saved).some(([key, value]) => unsure(value) && isEntry(key, key in now ? now[key] : null));
}

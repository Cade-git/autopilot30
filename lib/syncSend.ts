import { isEntry } from "./storage/validate";
import { changesSince, toEntries, unsure, without, type Entries } from "./sync";
import type { AppState } from "./types";

const told = new Set<string>();
/** Once per entry and page load: the same one comes by on every sync. */
const logOnce = (message: string) => {
  if (told.has(message)) return;
  told.add(message);
  console.error(message);
};

/** Keep only entries the server will accept. One bad key must not block the rest of the batch. */
export function sendableChanges(changes: Entries, log: (message: string) => void = logOnce): Entries {
  const out: Entries = {};
  for (const [key, value] of Object.entries(changes)) {
    if (isEntry(key, value)) out[key] = value;
    else log(`sync skipped invalid entry ${key}`);
  }
  return out;
}

/** An entry that went out once and waits for an answer, but that this app would never send again. It would wait forever. */
const stuck = (key: string, value: unknown, now: Entries) => unsure(value) && !isEntry(key, key in now ? now[key] : null);

/**
 * The marker without entries that can never be sent. Only the marker forgets them: what the person logged stays on the
 * device as it is. Returns the same object when there is nothing to drop.
 */
export function dropUnsendable(saved: Entries, now: Entries): Entries {
  const kept = Object.entries(saved).filter(([key, value]) => !stuck(key, value, now));
  return kept.length === Object.keys(saved).length ? saved : Object.fromEntries(kept);
}

/**
 * True while something still has to reach the account, including what is on its way. An entry the server would refuse is
 * not waiting for anything, so it must not read as "Not yet" in Settings for good.
 */
export function hasPendingSync(saved: Entries, state: AppState, held: ReadonlySet<string> = new Set()): boolean {
  const now = toEntries(state);
  if (Object.keys(sendableChanges(without(changesSince(saved, now), held))).length > 0) return true;
  return Object.entries(without(saved, held)).some(([key, value]) => unsure(value) && !stuck(key, value, now));
}

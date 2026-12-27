/** Transient sync failures retry after this delay, then again on the next change or reconnect. */
export const SYNC_RETRY_MS = 4000;

export function isTransientSyncFailure(answer: unknown): boolean {
  return answer === "later";
}

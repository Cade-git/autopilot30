import { KEPT_PREFIX } from "./deviceOwner";

/** Set for this tab only after a wipe, so the landing page can say what happened. */
export const DELETED_NOTICE_KEY = "easylean:account-deleted";

const quietly = async (work: () => Promise<unknown>) => {
  try {
    await work();
  } catch {
    // A blocked or missing store has nothing of ours in it.
  }
};

/**
 * Only a deleted account clears the device. When a session just ended (a password change, a sign-out elsewhere), the
 * data stays, because logs that were not synced yet exist nowhere else.
 */
export const mustWipe = (access: { user?: string | null; deleted?: boolean } | null | undefined): boolean =>
  !!access?.deleted && !access.user;

/** Removes everything the app keeps on this device: local and session storage, databases, cached pages, reminders. */
export async function wipeDevice(): Promise<void> {
  // Somebody else's unsaved copy that waits on this phone is not this account's to delete.
  const kept: [string, string][] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      const value = key?.startsWith(KEPT_PREFIX) ? window.localStorage.getItem(key) : null;
      if (key && value) kept.push([key, value]);
    }
  } catch {
    // Storage is blocked.
  }
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      window[name].clear();
    } catch {
      // Storage is blocked.
    }
  }
  for (const [key, value] of kept) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage is blocked.
    }
  }
  try {
    window.sessionStorage.setItem(DELETED_NOTICE_KEY, "1");
  } catch {
    // Without storage the landing page just opens.
  }
  const work = Promise.all([
    quietly(async () => {
      if (typeof caches === "undefined") return;
      await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
    }),
    quietly(async () => {
      if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
      for (const { name } of await indexedDB.databases()) if (name) indexedDB.deleteDatabase(name);
    }),
    quietly(async () => {
      if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
      const registration = await navigator.serviceWorker.getRegistration();
      await (await registration?.pushManager?.getSubscription())?.unsubscribe();
    }),
  ]);
  // A stuck browser service must not keep somebody on a page of an account that is gone.
  await Promise.race([work, new Promise((done) => setTimeout(done, 2_000))]);
}

/** True once after a wipe. */
export function takeDeletedNotice(storage: Pick<Storage, "getItem" | "removeItem">): boolean {
  try {
    if (storage.getItem(DELETED_NOTICE_KEY) !== "1") return false;
    storage.removeItem(DELETED_NOTICE_KEY);
    return true;
  } catch {
    return false;
  }
}

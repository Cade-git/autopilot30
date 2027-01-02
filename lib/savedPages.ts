/** Where public/sw.js keeps which release its saved pages are from. */
export const RELEASE_CACHE = "easylean-release";

/** Where public/sw.js keeps a photo or text shared into the app until the import screen takes it. */
const SHARED_CACHE = "easylean-shared";

/** Something shared but never imported belongs to the person who is leaving, not to the next one on this phone. */
export async function forgetShared(): Promise<void> {
  try {
    await window.caches?.delete(SHARED_CACHE);
  } catch {
    // Blocked storage holds nothing either.
  }
}

/** The next app page comes from the server instead of the copy on this device, which stays for when there is no connection. */
export async function askServerNext(): Promise<void> {
  try {
    await window.caches?.delete(RELEASE_CACHE);
  } catch {
    // Blocked storage has no saved pages either.
  }
}

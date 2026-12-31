/** Where public/sw.js keeps which release its saved pages are from. */
export const RELEASE_CACHE = "easylean-release";

/** The next app page comes from the server instead of the copy on this device, which stays for when there is no connection. */
export async function askServerNext(): Promise<void> {
  try {
    await window.caches?.delete(RELEASE_CACHE);
  } catch {
    // Blocked storage has no saved pages either.
  }
}

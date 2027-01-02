/** A build file of ours, by its path. The service worker checks the same shape before it saves one. */
const BUILD_FILE = /^\/_next\/static\/[\w./~()%@-]+\.(?:js|css|woff2)(?:\?[\w=.-]+)?$/;

/**
 * The build files this page has loaded so far, from the browser's own record of what it fetched.
 *
 * On a first visit the service worker starts after the page, so it never saw these go by. The parts a page only
 * loads when it needs them are named by no page, so nothing else would ever save them, and the page would then
 * not open without a connection. The page hands this list over once the worker is in charge.
 */
export function loadedBuildFiles(entries: readonly { name: string }[], origin: string): string[] {
  const files = new Set<string>();
  for (const { name } of entries) {
    try {
      const url = new URL(name, origin);
      // With its query, when it has one: the worker looks a file up by its whole address.
      const file = url.pathname + url.search;
      if (url.origin === origin && BUILD_FILE.test(file) && !file.includes("..")) files.add(file);
    } catch {
      // Not an address.
    }
  }
  return [...files].slice(0, 150);
}

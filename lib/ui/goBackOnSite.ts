interface Entry { key: string; index: number; url: string | null }
interface SiteHistory { currentEntry: Entry | null; entries(): Entry[]; traverseTo(key: string): unknown }

const pathOf = (url: string | null) => {
  try {
    return url ? new URL(url).pathname : null;
  } catch {
    return null;
  }
};

/**
 * Goes back to the page of this site the visitor came from, past any jumps within this page.
 * False when there is none, for example after a link from a search or an email.
 */
export function goBackOnSite(win: Window = window): boolean {
  const here = win.location.pathname;
  const site = (win as Window & { navigation?: SiteHistory }).navigation;
  if (site?.currentEntry) {
    const at = site.currentEntry.index;
    // Only pages of this site are ever listed.
    const from = site.entries().filter((entry) => entry.index < at && pathOf(entry.url) !== here).at(-1);
    if (from) site.traverseTo(from.key);
    return !!from;
  }
  const opened = win.performance.getEntriesByType("navigation")[0]?.name ?? null;
  const movedHere = opened !== null && pathOf(opened) !== here;
  if (!movedHere && !win.document.referrer.startsWith(`${win.location.origin}/`)) return false;
  win.history.back();
  return true;
}

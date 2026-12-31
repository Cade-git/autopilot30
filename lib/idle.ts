/** Run work after first paint. Falls back to setTimeout when requestIdleCallback is missing. */
export function afterIdle(fn: () => void, timeout = 1800): () => void {
  if (typeof window === "undefined") return () => {};
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(() => fn(), { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 1);
  return () => window.clearTimeout(id);
}

export function isSitePath(pathname: string): boolean {
  return pathname === "/" || pathname === "/privacy" || pathname === "/terms" || pathname === "/refunds" || pathname === "/consumer-health-data" || pathname === "/support";
}

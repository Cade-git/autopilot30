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
  return pathname === "/" || pathname === "/privacy" || pathname === "/terms" || pathname === "/refunds" || pathname === "/consumer-health-data";
}

/**
 * Wait until after window load, then a short delay, then requestIdleCallback.
 * Keeps deferred chunk work out of the Lighthouse load window.
 */
export function afterLoadIdle(fn: () => void, delayMs = 2800, idleTimeout = 6000): () => void {
  if (typeof window === "undefined") return () => {};
  let delayId = 0;
  let idleStop: (() => void) | undefined;
  const start = () => {
    delayId = window.setTimeout(() => {
      idleStop = afterIdle(fn, idleTimeout);
    }, delayMs);
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
  return () => {
    window.removeEventListener("load", start);
    window.clearTimeout(delayId);
    idleStop?.();
  };
}

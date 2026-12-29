/** Offline tab taps must load the cached document; client routing shows Chromium's error page. */
export function shouldUseDocumentNavigation(online: boolean | undefined): boolean {
  return online === false;
}

export function offlineTabHref(href: string, online: boolean | undefined): { mode: "document" | "client"; href: string } {
  return shouldUseDocumentNavigation(online) ? { mode: "document", href } : { mode: "client", href };
}

type Listener = () => void;

let active: string | null = null;
const listeners = new Set<Listener>();

export function getActiveTab(): string | null {
  return active;
}

export function setActiveTab(href: string | null): void {
  if (active === href) return;
  active = href;
  listeners.forEach((listener) => listener());
}

export function subscribeActiveTab(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Show the tab and update the URL immediately, without waiting for the route payload. */
export function activateTab(href: string): void {
  setActiveTab(href);
  if (typeof window !== "undefined" && window.location.pathname !== href) {
    window.history.replaceState(window.history.state, "", href);
  }
}

type Listener = () => void;

let warm: string | null = null;
const listeners = new Set<Listener>();

export function getTabWarm(): string | null {
  return warm;
}

export function warmTab(href: string): void {
  warm = href;
  listeners.forEach((listener) => listener());
}

export function subscribeTabWarm(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let committed: string | null = null;
const commitListeners = new Set<Listener>();

export function getTabCommit(): string | null {
  return committed;
}

export function commitTab(href: string): void {
  committed = href;
  commitListeners.forEach((listener) => listener());
}

export function subscribeTabCommit(listener: Listener): () => void {
  commitListeners.add(listener);
  return () => commitListeners.delete(listener);
}

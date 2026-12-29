type Listener = () => void;

let preview: string | null = null;
const listeners = new Set<Listener>();

export function getTabPreview(): string | null {
  return preview;
}

export function setTabPreview(href: string | null): void {
  if (preview === href) return;
  preview = href;
  listeners.forEach((listener) => listener());
}

export function subscribeTabPreview(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

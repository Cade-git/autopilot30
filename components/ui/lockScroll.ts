/**
 * Holds the page still behind a sheet, and returns what lets it go again. The lock is on <html>, the page's real
 * scroller: on <body> it would turn the body into a scroller of its own, and the sticky top bar would jump away.
 * Where a scrollbar takes up room, that room is kept, so nothing moves sideways.
 */
export function lockScroll(root: Pick<HTMLElement, "style"> = document.documentElement, scrollbar = window.innerWidth - document.documentElement.clientWidth): () => void {
  const { overflow, scrollbarGutter } = root.style;
  root.style.overflow = "hidden";
  if (scrollbar > 0) root.style.scrollbarGutter = "stable";
  return () => {
    root.style.overflow = overflow;
    root.style.scrollbarGutter = scrollbarGutter;
  };
}

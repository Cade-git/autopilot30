/** Keep chip taps from leaving iOS scrolled to a focused search field. */

export interface FoodPrefScrollSnapshot {
  windowX: number;
  windowY: number;
  containers: { node: HTMLElement; top: number; left: number }[];
}

function isHTMLElement(node: Element | null): node is HTMLElement {
  return !!node && "scrollTop" in node && "style" in node;
}

function isSearchInput(node: Element | null): node is HTMLInputElement {
  if (!node || node.nodeName !== "INPUT") return false;
  const label = node.getAttribute("aria-label");
  return label === "Add a favorite" || label === "Add a dislike";
}

function overflowScrolls(node: HTMLElement): boolean {
  const style = typeof getComputedStyle === "function" ? getComputedStyle(node) : node.style;
  const overflowY = style.overflowY || style.overflow;
  const overflowX = style.overflowX || style.overflow;
  const scrollsY = (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && node.scrollHeight > node.clientHeight;
  const scrollsX = (overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay") && node.scrollWidth > node.clientWidth;
  return scrollsY || scrollsX;
}

export function focusedFoodPrefSearch(root: ParentNode | null): HTMLInputElement | null {
  const active = typeof document === "undefined" ? null : document.activeElement;
  if (!isSearchInput(active) || !root?.contains(active)) return null;
  return active;
}

export function captureFoodPrefScroll(from: Element | null): FoodPrefScrollSnapshot {
  const containers: FoodPrefScrollSnapshot["containers"] = [];
  let node: Element | null = from;
  while (node) {
    if (isHTMLElement(node) && overflowScrolls(node)) {
      containers.push({ node, top: node.scrollTop, left: node.scrollLeft });
    }
    node = node.parentElement;
  }
  return {
    windowX: window.scrollX,
    windowY: window.scrollY,
    containers,
  };
}

export function restoreFoodPrefScroll(snapshot: FoodPrefScrollSnapshot): void {
  if (window.scrollX !== snapshot.windowX || window.scrollY !== snapshot.windowY) {
    window.scrollTo(snapshot.windowX, snapshot.windowY);
  }
  for (const container of snapshot.containers) {
    if (container.node.scrollTop !== container.top) container.node.scrollTop = container.top;
    if (container.node.scrollLeft !== container.left) container.node.scrollLeft = container.left;
  }
}

/** Chip taps never focus search. If search is already focused, blur it and keep the current scroll. */
export function handleFoodChipPointerDown(
  event: { preventDefault: () => void; currentTarget: EventTarget | null },
  root: ParentNode | null = typeof document === "undefined" ? null : document.querySelector(".food-pref-editor"),
): void {
  event.preventDefault();
  const chip = event.currentTarget as { closest?: (selector: string) => ParentNode | null } | null;
  const editor = chip?.closest?.(".food-pref-editor") ?? root;
  const search = focusedFoodPrefSearch(editor);
  if (!search) return;
  const snapshot = captureFoodPrefScroll(search);
  search.blur();
  requestAnimationFrame(() => restoreFoodPrefScroll(snapshot));
}

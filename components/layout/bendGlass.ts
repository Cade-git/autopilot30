/**
 * Makes the tab bar dip under a finger and spring back. The bar's shape is a path that is
 * redrawn while pressed; the links themselves never move, so taps always land.
 */
const DEPTH = 7;

// The glass reaches 4px above the resting bar, leaving space for the rebound. Both edges move
// together, so a press near either end keeps the cap round.
function outline(width: number, height: number, x: number, depth: number) {
  const r = (height - 1) / 2;
  const left = r + 0.5;
  const right = width - left;
  const center = Math.max(left, Math.min(x, right));
  const radius = Math.min(width * 0.35, 118);
  const a = Math.max(center - radius, left);
  const b = Math.min(center + radius, right);
  const y = (p: number) => 4.5 + (depth * (1 + Math.cos((Math.PI * (p - center)) / radius))) / 2;
  const [l, m, h] = [y(a), y(center), y(b)];
  const u = (a + center) / 2;
  const v = (b + center) / 2;
  const d = 2 * r;
  return (
    `M${left} ${l} H${a} C${u} ${l} ${u} ${m} ${center} ${m} C${v} ${m} ${v} ${h} ${b} ${h} ` +
    `H${right} a${r} ${r} 0 0 1 0 ${d} H${b} ` +
    `C${v} ${h + d} ${v} ${m + d} ${center} ${m + d} C${u} ${m + d} ${u} ${l + d} ${a} ${l + d} ` +
    `H${left} a${r} ${r} 0 0 1 0 ${-d}Z`
  );
}

export function bendGlass(root: HTMLElement): () => void {
  const plate = root.querySelector<HTMLElement>(".nav-plate")!;
  const rim = root.querySelector<SVGPathElement>(".nav-rim path")!;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const rail = window.matchMedia("(min-width: 1024px)");
  const canBend = CSS.supports("clip-path", 'path("M0 0 H10 V10 Z")');
  let frame = 0;
  let release: (() => void) | undefined;
  let pressed: HTMLElement | null = null;

  function draw(x: number, depth: number, width: number, height: number) {
    const shape = outline(width, height, x, depth);
    rim.setAttribute("d", shape);
    if (canBend) plate.style.clipPath = `path("${shape}")`;
  }

  function reset() {
    cancelAnimationFrame(frame);
    release = undefined;
    pressed?.style.removeProperty("--press");
    pressed = null;
    root.style.removeProperty("--dip");
    const { width, height } = root.getBoundingClientRect();
    if (width > 0 && !rail.matches) draw(width / 2, 0, width, height);
  }

  function press(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || reduced.matches || rail.matches || !(e.target instanceof Element)) return;
    const tab = e.target.closest<HTMLElement>("a");
    if (!tab) return;
    reset();
    const { width, height, left } = root.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    const middle = box.left - left + box.width / 2;
    const thumb = middle + (e.clientX - left - middle) * 0.35;
    const start = performance.now();
    let released = false;
    let up = 0;
    pressed = tab;
    const animate = (now: number) => {
      const t = Math.max(0, now - start);
      if (released && t >= 95 && !up) up = now;
      const elapsed = now - up;
      if (up && elapsed > 320) return reset();
      const amount = up
        ? Math.cos(elapsed / 49) * Math.exp(-elapsed / 78)
        : Math.sin((Math.min(1, t / 95) * Math.PI) / 2);
      if (canBend) draw(thumb, amount * DEPTH, width, height);
      tab.style.setProperty("--press", String(Math.max(0, amount)));
      root.style.setProperty("--dip", `${tab.matches("[aria-current]") ? amount * 5 : 0}px`);
      frame = t < 95 || released ? requestAnimationFrame(animate) : 0;
    };
    release = () => {
      released = true;
      if (!frame) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
  }
  const lift = () => release?.();

  const observer = new ResizeObserver(reset);
  observer.observe(root);
  root.addEventListener("pointerdown", press);
  root.addEventListener("pointerleave", lift);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, lift);
  reset();
  return () => {
    observer.disconnect();
    root.removeEventListener("pointerdown", press);
    root.removeEventListener("pointerleave", lift);
    for (const type of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(type, lift);
    reset();
  };
}

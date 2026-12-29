import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("premium-simple UI primitives", () => {
  it("keeps the type scale, glass recipe, and reduced-motion skeleton", () => {
    const css = read("app/globals.css");
    expect(css).toContain(".large-title");
    expect(css).toContain(".screen-title");
    expect(css).toContain(".numeral");
    expect(css).toContain("--danger: 255 59 48");
    expect(css).toContain("blur(var(--glass-blur))");
    expect(css).toContain("skeleton-shimmer");
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain("(hover: none) and (pointer: coarse)");
  });

  it("keeps press, empty-state, and sheet primitives on transform and opacity", () => {
    expect(read("components/ui/Button.tsx")).toContain("press");
    expect(read("components/ui/EmptyState.tsx")).toContain("max-w-[30ch]");
    expect(read("components/ui/Sheet.tsx")).toContain("sheet-dialog");
    expect(read("components/ui/springs.ts")).toContain("revealSpring");
    expect(read("components/layout/AppScreen.tsx")).toContain('aria-label="Loading"');
    expect(read("components/layout/AppScreen.tsx")).toContain("skeleton-block");
  });
});

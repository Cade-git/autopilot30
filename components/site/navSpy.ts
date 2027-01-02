/** A section of the landing page and how far down the screen its top edge is. */
export interface SectionMark<Id extends string> {
  id: Id;
  top: number;
}

/**
 * Which nav link to mark while the page scrolls. None at the very top, and none until the first linked section
 * has come up to the nav: the part about other apps is not "How it works".
 */
export function activeSection<Id extends string>(marks: SectionMark<Id>[], scrollY: number, line = 120): Id | "top" {
  if (scrollY < 80 || !marks.length) return "top";
  const reached = marks.filter((mark) => mark.top <= line + 200);
  if (!reached.length) return "top";
  return [...reached].sort((a, b) => Math.abs(a.top - line) - Math.abs(b.top - line))[0].id;
}

/** A band of the page: where its edges are on screen, and its background as the browser reports it. */
export interface Band {
  top: number;
  bottom: number;
  color: string;
}

/**
 * The background of the band that is behind the nav, at `line` px from the top of the screen.
 * "" when that band has no colour of its own, which means the page colour.
 */
export function colorBehind(bands: Band[], line: number): string {
  const band = bands.find((b) => b.top <= line && b.bottom > line);
  if (!band || band.color === "transparent" || /^rgba\(.*,\s*0\)$/.test(band.color)) return "";
  return band.color;
}

/**
 * How tall the strip above the nav may be, as a CSS length: "" for its full height, or shorter when the band
 * behind the nav ends before the strip does.
 */
export function stripEnd(bands: Band[], line: number, full: number): string {
  const band = bands.find((b) => b.top <= line && b.bottom > line);
  return band && band.bottom < full ? `${Math.round(band.bottom)}px` : "";
}

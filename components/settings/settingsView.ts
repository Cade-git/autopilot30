/** The parts of "Edit your plan" a Settings row can open the sheet at. */
export type PlanField = "weight" | "goal" | "steps" | "meals";

/**
 * Where a fold that has just opened should scroll to, if anywhere.
 * `top` and `bottom` are its edges on screen; `viewTop` and `viewBottom` are the edges of the part of the screen
 * that nothing fixed covers (under the top bar, above the tab bar).
 * In view already: stay. Fits: the smallest move that shows all of it. Taller than the space: its heading to the top.
 */
export function foldScroll(top: number, bottom: number, viewTop: number, viewBottom: number): "start" | "nearest" | null {
  if (top >= viewTop && bottom <= viewBottom) return null;
  return bottom - top > viewBottom - viewTop ? "start" : "nearest";
}

/**
 * What Save plan sends for a weight. A field nobody touched sends back the saved weight exactly,
 * so showing it in pounds and reading it back can never look like a change.
 */
export function weightToSave(typed: string, shownAtOpen: string, savedKg: number, toKg: (shown: number) => number, parse: (text: string) => number | null): number | null {
  if (typed.trim() === shownAtOpen.trim()) return savedKg;
  const n = parse(typed);
  return n === null ? null : toKg(n);
}

interface TypedWeight {
  text: string;
  /** What the field itself says is wrong, if anything. */
  error: string | null;
}

/**
 * Why Save plan cannot save yet: the field to show, and whether it has no message of its own (an empty field).
 * Null when both weights are good. The button stays live either way, so a tap always answers.
 */
export function planWeightBlock(weight: TypedWeight, goal: TypedWeight, parse: (text: string) => number | null): { field: "weight" | "goal"; needsMessage: boolean } | null {
  const bad = (w: TypedWeight) => !!w.error || parse(w.text) === null;
  if (!bad(weight) && !bad(goal)) return null;
  return { field: bad(weight) ? "weight" : "goal", needsMessage: !weight.error && !goal.error };
}

/** A weight field's text and the weight it stands for, kept while the field reads as a real weight. */
export interface GoodWeights {
  weight: string;
  goal: string;
}

/**
 * The weights the plan sheet may calculate from: what is typed while both weights are good, and the last good pair while
 * either one is not. So the preview never shows a target the app would not give. The same object comes back when nothing changed.
 */
export function lastGoodWeights(last: GoodWeights, typed: GoodWeights, blocked: boolean): GoodWeights {
  return blocked || (typed.weight === last.weight && typed.goal === last.goal) ? last : typed;
}

/** What the account card shows in its round badge: a person where there is no account to name, else the email's first letter. */
export function accountBadge(email: string | null, localOnly: boolean, pending: boolean): "person" | string {
  if (localOnly || pending) return "person";
  return (email?.[0] ?? "E").toUpperCase();
}

/** An email in two parts, so a long one can break at the @ before it breaks anywhere else. */
export function emailParts(email: string): [string, string] {
  const at = email.lastIndexOf("@");
  return at < 1 ? [email, ""] : [email.slice(0, at), email.slice(at)];
}

/**
 * How far to scroll a sheet back up so that the view starts on a whole row.
 * `rows` are the rows' edges on screen, `edge` is where the view starts (under the sheet's heading).
 * 0 when no row is cut by that edge.
 */
export function wholeRowShift(rows: { top: number; bottom: number }[], edge: number): number {
  const cut = rows.find((row) => row.top < edge - 1 && row.bottom > edge + 1);
  return cut ? Math.ceil(edge - cut.top) : 0;
}

/**
 * A time zone as people say it: "America/Chicago" is "Central Time".
 * A device that cannot name it shows the place instead ("Chicago"), never the raw id.
 */
export function zoneLabel(timeZone: string, at: Date = new Date()): string {
  for (const timeZoneName of ["longGeneric", "long"] as const) {
    try {
      const named = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value;
      if (named) return named;
    } catch {
      // An older browser does not know this style, or this zone. Try the next one.
    }
  }
  return (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
}

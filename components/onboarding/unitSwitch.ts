/** What a weight box held before the units were switched, and what it was changed to. */
export interface Switched {
  before: string;
  after: string;
}

/**
 * The text for a weight box after a units switch. Switching back without typing gives back exactly what was there,
 * so 205 lb does not come back as 204.9 after a look at kilograms, and kilograms can be shown to one decimal.
 */
export function switchedText(current: string, last: Switched | undefined, convert: (text: string) => string): { text: string; memory: Switched } {
  const text = last && last.after === current ? last.before : convert(current);
  return { text, memory: { before: current, after: text } };
}

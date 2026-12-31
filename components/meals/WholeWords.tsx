/** Longer than this, a hyphenated word may still break, so it can never be wider than a narrow card. */
const LONGEST = 12;

/** A name in which a short hyphenated word such as "Stir-Fry" stays on one line. Only how it is drawn: the text is the same. */
export function WholeWords({ children }: { children: string }) {
  return children.split(/(\S+-\S+)/).map((part, i) =>
    i % 2 && part.length <= LONGEST ? <span key={i} className="whitespace-nowrap">{part}</span> : part);
}

import { linkInText, readPageLink, readRecipeLink } from "./recipeLink";

/** A link the import can use, out of whatever was copied. */
export function recipeLinkIn(copied: string): string | null {
  const link = linkInText(copied);
  return link && (readRecipeLink(link) || readPageLink(link)) ? link : null;
}

let offered: string | null = null;
/** Hands a link to the import screen without putting it in the address. */
export const offerRecipeLink = (link: string) => { offered = link; };
export function takeOfferedLink(): string | null {
  const link = offered;
  offered = null;
  return link;
}

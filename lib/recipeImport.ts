import { compressRecipeImages } from "./compressImage";
import { linkInText, readPageLink, readRecipeLink } from "./recipeLink";
import { isRecipePhotoPublicEnabled } from "./recipePhoto";

/** The browser's side of recipe import: asks the server what is open, sends the photo or link, and can be cancelled. */
export interface ImportStatus {
  /** Recipes from websites. Free, so there is no daily count. */
  link: { enabled: boolean };
  photo: { enabled: boolean; remainingToday: number; dailyLimit: number };
}

/** "a website or a photo", for whatever is open right now. */
export function importSources({ link, photo }: ImportStatus): string {
  return [link.enabled && "a website", photo.enabled && "a photo"].filter(Boolean).join(" or ");
}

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

/** Its message is ready to show. */
export class ImportError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const WORDS: Record<string, string> = {
  slow_down: "That was a lot of imports at once. Wait a minute and try again.",
  signed_out: "Sign in again to import a recipe.",
  consent_required: "Agree to the updated terms first, then try again.",
  not_paid: "Recipe import is part of the EasyLean plan.",
  photo_disabled: "Photo import is off right now. You can still paste or type a recipe.",
  link_disabled: "Importing from websites is off right now. You can still paste or type a recipe.",
  not_allowed: "Recipe import isn't open for your account yet.",
  bad_request: "We couldn't use that. Try another link or photo.",
};
const FALLBACK = "Something went wrong. Check your connection and try again.";

async function send(path: string, body: unknown, signal: AbortSignal): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ImportError("offline", FALLBACK);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return json;
  const code = typeof json.error === "string" ? json.error : "try_again";
  const fromServer = typeof json.message === "string" ? json.message.trim() : "";
  // Never show a bare error code. A missing or code-only message becomes the friendly line for that code.
  const message = fromServer && fromServer !== code ? fromServer : (WORDS[code] ?? FALLBACK);
  throw new ImportError(code, message);
}

/** Null when nothing can be offered: signed out, offline, or not set up. */
export async function fetchImportStatus(): Promise<ImportStatus | null> {
  try {
    const res = await fetch("/api/recipes/ai-status", { cache: "no-store" });
    if (!res.ok) return null;
    const said = (await res.json()) as ImportStatus;
    // The public switch can only hide photo import. It never turns it on.
    return {
      link: { enabled: !!said.link?.enabled },
      photo: { ...said.photo, enabled: said.photo.enabled && isRecipePhotoPublicEnabled() },
    };
  } catch {
    return null;
  }
}

export async function importPhotos(files: readonly File[], signal: AbortSignal): Promise<unknown> {
  let images;
  try {
    images = await compressRecipeImages(files);
  } catch {
    throw new ImportError("bad_photo", "We couldn't open that photo. Try another one, or a screenshot of it.");
  }
  signal.throwIfAborted();
  return (await send("/api/recipes/parse", { images }, signal)).recipe;
}

export async function importPage(url: string, signal: AbortSignal): Promise<unknown> {
  return (await send("/api/recipes/link", { url }, signal)).recipe;
}

export interface SharedRecipe {
  files: File[];
  link: string;
  /** They already said yes to this link, so reading starts by itself. */
  start?: boolean;
}

/** Takes what the phone's share menu left behind (public/sw.js) and deletes it. Null when there is nothing. */
export async function takeSharedRecipe(): Promise<SharedRecipe | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open("easylean-shared");
    const info = await cache.match("/shared-recipe/info");
    if (!info) return null;
    const { title = "", text = "", url = "", files: count = 0 } = (await info.json()) as { title?: string; text?: string; url?: string; files?: number };
    const files: File[] = [];
    for (let i = 0; i < count; i++) {
      const blob = await (await cache.match(`/shared-recipe/${i}`))?.blob();
      if (blob) files.push(new File([blob], "shared", { type: blob.type }));
    }
    await caches.delete("easylean-shared");
    return { files, link: linkInText(url) || linkInText(text) || linkInText(title) };
  } catch {
    return null;
  }
}

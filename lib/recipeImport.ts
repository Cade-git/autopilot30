import { compressRecipeImages } from "./compressImage";
import { linkInText, readPageLink, readRecipeLink } from "./recipeLink";
import { isRecipePhotoPublicEnabled, isRecipeVideoPublicEnabled } from "./recipePhoto";

/** The browser's side of recipe import: asks the server what is open, sends the photo, video, or link, and can be cancelled. */
export interface ImportStatus {
  /** Recipes from websites. Free, so there is no daily count. */
  link: { enabled: boolean };
  photo: { enabled: boolean; remainingToday: number; dailyLimit: number };
  video: { enabled: boolean; remainingToday: number; dailyLimit: number; maxSeconds: number; maxMb: number };
}

/** "a website, a video, or a photo", for whatever is open right now. */
export function importSources({ link, video, photo }: ImportStatus): string {
  const open = [link.enabled && "a website", video.enabled && "a video", photo.enabled && "a photo"].filter((s): s is string => !!s);
  return open.length < 3 ? open.join(" or ") : `${open.slice(0, -1).join(", ")}, or ${open.at(-1)}`;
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
  video_disabled: "Video import is not available right now. You can still import from a website or a photo.",
  link_disabled: "Importing from websites is off right now. You can still paste or type a recipe.",
  not_allowed: "Recipe import isn't open for your account yet.",
};
/** What the last answer from the server allowed. Every sentence about video import follows this one value. */
let videoOpen = false;
const badRequestWords = () => videoOpen
  ? "We couldn't use that. Try another link, video, or photo."
  : "We couldn't use that. Try another link or photo.";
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
  const message = fromServer && fromServer !== code ? fromServer : (code === "bad_request" ? badRequestWords() : WORDS[code] ?? FALLBACK);
  throw new ImportError(code, message);
}

/** Null when nothing can be offered: signed out, offline, or not set up. */
export async function fetchImportStatus(): Promise<ImportStatus | null> {
  try {
    const res = await fetch("/api/recipes/ai-status", { cache: "no-store" });
    if (!res.ok) return null;
    const said = (await res.json()) as ImportStatus;
    // The public switches can only hide an option. They never turn one on.
    videoOpen = said.video.enabled && isRecipeVideoPublicEnabled();
    return {
      link: { enabled: !!said.link?.enabled },
      photo: { ...said.photo, enabled: said.photo.enabled && isRecipePhotoPublicEnabled() },
      video: { ...said.video, enabled: videoOpen },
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

export async function importLink(url: string, caption: string, signal: AbortSignal): Promise<unknown> {
  return (await send("/api/recipes/video", { url, caption }, signal)).recipe;
}

const BY_NAME: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };

/** Some phones leave the type empty or call it something else, so the file name decides then. */
export function videoType(file: { name: string; type: string }): string | null {
  const type = file.type.split(";")[0];
  if (Object.values(BY_NAME).includes(type)) return type;
  if (type && type !== "video/x-m4v" && type !== "application/octet-stream") return null;
  return BY_NAME[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export const minutesText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Null when this browser can't tell. The server then reads only the allowed length. */
function videoSeconds(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (seconds: number | null) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => done(null), 8000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** XMLHttpRequest because fetch can't report how much of an upload is done. */
function upload(url: string, file: Blob, onProgress: (part: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    const fail = () => reject(new ImportError("upload_failed", "The upload stopped. Check your connection and try again."));
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : fail());
    xhr.onerror = fail;
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    signal.addEventListener("abort", stop);
    // The same form Supabase's own library sends.
    const form = new FormData();
    form.append("cacheControl", "60");
    form.append("", file);
    xhr.send(form);
  });
}

export async function importVideo(
  file: File,
  caption: string,
  limits: Pick<ImportStatus["video"], "maxSeconds" | "maxMb">,
  onProgress: (part: number) => void,
  signal: AbortSignal,
): Promise<unknown> {
  const mimeType = videoType(file);
  if (!mimeType) throw new ImportError("bad_type", "Use an MP4, MOV, or WebM video.");
  if (file.size > limits.maxMb * 1024 * 1024) throw new ImportError("too_large", `That video is over ${limits.maxMb} MB. Try a shorter one.`);
  const seconds = await videoSeconds(file);
  signal.throwIfAborted();
  // Half a second of slack: a "3 minute" recording often runs a few frames over.
  if (seconds !== null && seconds > limits.maxSeconds + 0.5) {
    throw new ImportError("too_long", `That video is ${minutesText(seconds)} long. Videos can be up to ${minutesText(limits.maxSeconds)}.`);
  }
  const { path, uploadUrl } = await send("/api/recipes/video/upload-url", { mimeType, size: file.size }, signal);
  await upload(String(uploadUrl), new Blob([file], { type: mimeType }), onProgress, signal);
  onProgress(1);
  return (await send("/api/recipes/video", { path, caption }, signal)).recipe;
}

export interface SharedRecipe {
  files: File[];
  link: string;
  caption: string;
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
    const link = linkInText(url) || linkInText(text) || linkInText(title);
    return { files, link, caption: text.replace(link, "").trim() };
  } catch {
    return null;
  }
}

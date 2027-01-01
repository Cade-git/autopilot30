/** Links to video sites. They can't be imported, but older recipes were, and keep their link. Shared by the import screen and the server. */
export type RecipeLink =
  | { site: "youtube"; url: string }
  | { site: "tiktok"; url: string }
  | { site: "instagram"; url: string };

const HOSTS: Record<string, RecipeLink["site"]> = {
  "youtube.com": "youtube",
  "youtu.be": "youtube",
  "tiktok.com": "tiktok",
  "vm.tiktok.com": "tiktok",
  "instagram.com": "instagram",
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const parse = (raw: unknown): URL | null => {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  try {
    const trimmed = raw.trim();
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
};
const bareHost = (url: URL) => url.hostname.toLowerCase().replace(/^(www|m)\./, "");

/** Whether the address belongs to a video site, even when it is not one video. */
export function isVideoSite(raw: unknown): boolean {
  const url = parse(raw);
  return !!url && Object.hasOwn(HOSTS, bareHost(url));
}

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|igsh|ref$|_ga)/i;

/**
 * A web page that may hold a recipe, without tracking codes or anything after "#". This only checks the shape: the
 * server decides separately whether the address is safe to open (lib/server/recipeWeb).
 */
export function readPageLink(raw: unknown): { url: string; host: string } | null {
  const url = parse(raw);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  const host = bareHost(url);
  if (!/^(?=.{4,253}$)([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) || Object.hasOwn(HOSTS, host)) return null;
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  return url.href.length <= 1000 ? { url: url.href, host } : null;
}

/** The address kept with a saved recipe: https, and at most 500 characters. */
export function readSourceUrl(raw: unknown): string | undefined {
  const video = readRecipeLink(raw);
  if (video) return video.url;
  const page = readPageLink(raw)?.url.replace(/^http:/, "https:");
  if (!page) return undefined;
  const short = page.length <= 500 ? page : page.split("?")[0];
  return short.length <= 500 ? short : undefined;
}

/** "Budget Bytes". Letters, numbers, and everyday punctuation only. */
export function readSiteName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const name = raw.replace(/[^\p{L}\p{N} .,&'’!+-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim();
  return name || undefined;
}

function youtubeId(url: URL, host: string): string | null {
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  const id = host === "youtu.be" ? first
    : first === "watch" ? url.searchParams.get("v") ?? ""
    : ["shorts", "live", "embed"].includes(first) ? second
    : "";
  return VIDEO_ID.test(id) ? id : null;
}

/** Null for anything but an https link to a video on a listed site. The address is rebuilt, never passed on as typed. */
export function readRecipeLink(raw: unknown): RecipeLink | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  const url = parse(raw);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = bareHost(url);
  const site = Object.hasOwn(HOSTS, host) ? HOSTS[host] : null;
  if (!site) return null;
  if (site === "youtube") {
    const id = youtubeId(url, host);
    return id ? { site, url: `https://www.youtube.com/watch?v=${id}` } : null;
  }
  if (url.pathname.length < 2) return null;
  const origin = host === "vm.tiktok.com" ? "https://vm.tiktok.com" : site === "tiktok" ? "https://www.tiktok.com" : "https://www.instagram.com";
  return { site, url: `${origin}${url.pathname}` };
}

/** Finds the first link in shared text: Android often puts the address in the text field. */
export function linkInText(raw: string): string {
  return raw.match(/https?:\/\/[^\s<>"]+/i)?.[0].replace(/[).,;:!?'’]+$/, "") ?? "";
}

/** "@name", or undefined. Only plain handles, so nothing else can be shown as a creator. */
export function readCreatorHandle(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const handle = raw.trim().replace(/^@/, "");
  return /^[\p{L}\p{N}_.-]{1,40}$/u.test(handle) ? `@${handle}` : undefined;
}

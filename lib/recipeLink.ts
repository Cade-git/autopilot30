/** Which recipe links we accept. Shared by the import screen and the server; the server never opens any other address. */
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
  let url: URL;
  try {
    const trimmed = raw.trim();
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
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
  return raw.match(/https:\/\/[^\s]+/)?.[0] ?? "";
}

/** "@name", or undefined. Only plain handles, so nothing else can be shown as a creator. */
export function readCreatorHandle(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const handle = raw.trim().replace(/^@/, "");
  return /^[\p{L}\p{N}_.-]{1,40}$/u.test(handle) ? `@${handle}` : undefined;
}

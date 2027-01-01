/**
 * What may leave the app for visit counts and error reports. Everything here is a list of what is allowed,
 * so a new kind of detail stays out until somebody adds it.
 */

/** Every page there is. An address that isn't one of these is sent as "/other". */
export const PAGES: readonly string[] = [
  "/", "/account", "/agree", "/app", "/consumer-health-data", "/demo", "/demo/edit", "/demo/paywall",
  "/demo/plan", "/film", "/groceries", "/household", "/join", "/login", "/meals", "/meals/import",
  "/onboarding", "/onboarding/finish", "/onboarding/plan", "/paywall", "/privacy", "/progress", "/refunds",
  "/reset", "/settings", "/signin", "/success", "/support", "/terms", "/today",
];

/** The page alone: no search words, invite codes, sign-in codes or anything else from the address. */
export function cleanPath(address: string): string {
  let path = "";
  try {
    path = new URL(address, "https://easylean.app").pathname.replace(/\/+$/, "") || "/";
  } catch {
    // Not an address.
  }
  return PAGES.includes(path) ? path : "/other";
}

/** The same address with nothing but its page. */
export function cleanUrl(address: string): string {
  try {
    return new URL(address, "https://easylean.app").origin + cleanPath(address);
  } catch {
    return "https://easylean.app/other";
  }
}

export interface Frame { file: string; fn: string; line: number; col: number }

export interface ErrorReport {
  name: string;
  /** Only for faults the browser words itself. Anything else could quote what somebody typed. */
  message: string;
  page: string;
  frames: Frame[];
  browser: string;
  system: string;
}

const NAMES = ["TypeError", "ReferenceError", "RangeError", "SyntaxError", "URIError", "ChunkLoadError", "SecurityError", "QuotaExceededError", "NotFoundError", "InvalidStateError", "AbortError", "TimeoutError", "NetworkError"];
const WORDED = ["TypeError", "ReferenceError", "RangeError"];
export const BROWSERS = ["Edge", "Firefox", "Chrome", "Safari", "Server", "Other"];
export const SYSTEMS = ["iOS", "Android", "Windows", "macOS", "Server", "Other"];
export const MAX_FRAMES = 20;

const FN = /^[A-Za-z_$][\w$.]{0,59}$/;
/** Our own built files, in the browser or on the server. */
const FILE = /^\/_next\/(?:static|server)\/[\w\-./~()[\]%@]{1,180}$/;

export const cleanName = (name: unknown): string => (typeof name === "string" && NAMES.includes(name) ? name : "Error");

const ID = "[A-Za-z_$][A-Za-z_$]{0,39}";
/** A name from the code, such as "day.meals". */
const REF = `[A-Za-z_$][\\w$]{0,39}(?:\\.[A-Za-z_$][\\w$]{0,39}){0,4}`;
const SENTENCES = [
  `Cannot (?:read|set) propert(?:y|ies) of (?:undefined|null)(?: \\((?:reading|setting) '${ID}'\\))?`,
  `Cannot access '${ID}' before initialization`,
  "Cannot convert undefined or null to object",
  `Cannot destructure property '${ID}' of '${REF}' as it is (?:undefined|null)\\.`,
  `${REF} is not (?:a function|a constructor|defined|iterable|an object)`,
  `(?:undefined|null) is not an object \\(evaluating '${REF}'\\)`,
  `${REF} is (?:undefined|null)`,
  `can't access property "${ID}", ${REF} is (?:undefined|null)`,
  `Can't find variable: ${ID}`,
  "Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource\\.", "Maximum call stack size exceeded\\.?",
  "Invalid array length", "Invalid time value", "Invalid Date", "Assignment to constant variable\\.", "too much recursion",
].map((s) => new RegExp(`^${s}$`));

/** The browser's own wording, or nothing. Numbers go too. */
export function cleanMessage(name: string, message: unknown): string {
  if (typeof message !== "string") return "";
  const react = /Minified React error #(\d{1,4})\b/.exec(message);
  if (react) return `React error ${react[1]}`;
  if (!WORDED.includes(name)) return "";
  // The whole sentence has to be one a browser writes itself. Anything before or after it could be somebody's words.
  return SENTENCES.some((s) => s.test(message)) ? message.replace(/\d+/g, "0") : "";
}

function cleanFile(address: string): string | null {
  const at = address.search(/\/_next\/static\//);
  if (at >= 0) return address.slice(at).split(/[?#]/)[0];
  const server = /[\\/]\.next[\\/]server[\\/](.+)$/.exec(address);
  return server ? `/_next/server/${server[1].replaceAll("\\", "/").split(/[?#]/)[0]}` : null;
}

/** Chrome writes "at fn (address:1:2)", Safari and Firefox "fn@address:1:2". Lines from anything but our files are left out. */
export function cleanFrames(stack: unknown): Frame[] {
  if (typeof stack !== "string") return [];
  const frames: Frame[] = [];
  for (const line of stack.slice(0, 20_000).split("\n")) {
    const found = /^\s*at (?:async )?(?:new )?(?:(\S+) (?:\[as \S+\] )?\()?(\S+?):(\d{1,7}):(\d{1,7})\)?$/.exec(line) ?? /^([^@]*)@(\S+?):(\d{1,7}):(\d{1,7})$/.exec(line.trim());
    const file = found && cleanFile(found[2]);
    if (!found || !file || !FILE.test(file)) continue;
    frames.push({ file, fn: FN.test(found[1] ?? "") ? found[1] : "?", line: Number(found[3]), col: Number(found[4]) });
    if (frames.length === MAX_FRAMES) break;
  }
  return frames;
}

/** The family alone, never the version or the model of the phone. */
export function deviceOf(agent: string): { browser: string; system: string } {
  const browser = /Edg/.test(agent) ? "Edge" : /Firefox|FxiOS/.test(agent) ? "Firefox" : /Chrome|CriOS/.test(agent) ? "Chrome" : /Safari/.test(agent) ? "Safari" : "Other";
  const system = /iPhone|iPad|iPod/.test(agent) ? "iOS" : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "macOS" : "Other";
  return { browser, system };
}

export function cleanError(error: unknown, address: string, device: { browser: string; system: string }): ErrorReport {
  const e = typeof error === "object" && error !== null ? (error as { name?: unknown; message?: unknown; stack?: unknown }) : {};
  const name = cleanName(e.name);
  return { name, message: cleanMessage(name, e.message), page: cleanPath(address), frames: cleanFrames(e.stack), browser: device.browser, system: device.system };
}

/** The same rules again on the server, for whatever a browser sends. Null when it isn't a report. */
export function readReport(v: Record<string, unknown>): ErrorReport | null {
  if (!Array.isArray(v.frames) || v.frames.length > MAX_FRAMES || typeof v.page !== "string") return null;
  const frames: Frame[] = [];
  for (const f of v.frames as unknown[]) {
    if (typeof f !== "object" || f === null) return null;
    const { file, fn, line, col } = f as Record<string, unknown>;
    if (typeof file !== "string" || !FILE.test(file) || !Number.isInteger(line) || !Number.isInteger(col)) return null;
    frames.push({ file, fn: typeof fn === "string" && FN.test(fn) ? fn : "?", line: Number(line), col: Number(col) });
  }
  const name = cleanName(v.name);
  // "React error 418" has already lost its wording, so it is read back as it is.
  const react = typeof v.message === "string" && /^React error \d{1,4}$/.test(v.message);
  return {
    name,
    message: react ? (v.message as string) : cleanMessage(name, v.message),
    page: cleanPath(v.page),
    frames,
    browser: BROWSERS.includes(v.browser as string) ? (v.browser as string) : "Other",
    system: SYSTEMS.includes(v.system as string) ? (v.system as string) : "Other",
  };
}

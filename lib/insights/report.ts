import { cleanError, deviceOf } from "./clean";
import { insightsEnabled, optedOut } from "./flag";

const MAX_PER_VISIT = 5;
const seen = new Set<string>();

/** Sends what broke and where in our code. Never throws, and one fault is sent once per visit. */
export function reportError(error: unknown): void {
  try {
    if (!insightsEnabled() || optedOut() || seen.size >= MAX_PER_VISIT) return;
    const report = cleanError(error, window.location.href, deviceOf(navigator.userAgent));
    // Nothing of ours in it: a browser extension, or a script the phone added.
    if (!report.frames.length && !report.message.startsWith("React error")) return;
    const key = `${report.name}|${report.message}|${report.frames[0]?.file}|${report.frames[0]?.line}|${report.frames[0]?.col}`;
    if (seen.has(key)) return;
    seen.add(key);
    void fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(report), keepalive: true, credentials: "omit" }).catch(() => {});
  } catch {
    // Reporting must never be what breaks.
  }
}

let listening = false;

export function listenForErrors(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("error", (event) => reportError(event.error));
  window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
}

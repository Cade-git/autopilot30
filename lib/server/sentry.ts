import { randomUUID } from "node:crypto";
import { resolveBuildId } from "@/lib/buildId";
import { insightsEnabled } from "@/lib/insights/flag";
import type { ErrorReport } from "@/lib/insights/clean";

/** Where reports go: https://<key>@<host>/<project>. Null when unset or not an address of that shape. */
export function readDsn(value: string | undefined): { url: string; key: string } | null {
  try {
    const dsn = new URL(value?.trim() ?? "");
    const project = dsn.pathname.slice(1);
    if (dsn.protocol !== "https:" || !/^[a-z0-9]{8,64}$/i.test(dsn.username) || !/^\d+$/.test(project)) return null;
    return { url: `https://${dsn.host}/api/${project}/envelope/`, key: dsn.username };
  } catch {
    return null;
  }
}

export const errorsOn = (): boolean => insightsEnabled() && readDsn(process.env.SENTRY_DSN) !== null;

/** The whole event. There is no person, device ID, network address, cookie or request in it. */
export function sentryEvent(report: ErrorReport, id: string, now: Date) {
  return {
    event_id: id,
    timestamp: now.toISOString(),
    platform: "javascript",
    level: "error",
    release: resolveBuildId(),
    environment: process.env.VERCEL_ENV ?? "development",
    // Tells Sentry not to work out a network address. The project's own setting is a second lock.
    user: { ip_address: null },
    transaction: report.page,
    tags: { page: report.page, browser: report.browser, system: report.system },
    exception: {
      values: [{
        type: report.name,
        value: report.message || "(wording left out)",
        // Sentry wants the call that failed last.
        stacktrace: { frames: report.frames.map((f) => ({ filename: f.file, function: f.fn, lineno: f.line, colno: f.col, in_app: true })).reverse() },
      }],
    },
  };
}

/** Sent from our server, so the visitor's network address never reaches Sentry. Never throws. */
export async function sendToSentry(report: ErrorReport): Promise<void> {
  const dsn = insightsEnabled() ? readDsn(process.env.SENTRY_DSN) : null;
  if (!dsn) return;
  const id = randomUUID().replaceAll("-", "");
  const now = new Date();
  const lines = [{ event_id: id, sent_at: now.toISOString() }, { type: "event" }, sentryEvent(report, id, now)];
  try {
    await fetch(dsn.url, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=easylean/1.0, sentry_key=${dsn.key}` },
      body: lines.map((line) => JSON.stringify(line)).join("\n"),
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Not reachable. The fault is still in the server's own log.
  }
}

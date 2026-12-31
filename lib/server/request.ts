import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { VISIT_HEADER, VISIT_ID } from "../visitId";
import { clientIpHeader } from "./env";

export const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Writes down why something failed, for the server's own log. A database message can quote what somebody typed, so
 * when the error has a code only the code is written.
 */
export function logFailure(what: string, error: unknown): void {
  const { code, name, message } = (typeof error === "object" && error ? error : {}) as { code?: unknown; name?: unknown; message?: unknown };
  const reason = [code, message, name].find((v) => typeof v === "string" && v) ?? "unknown";
  console.error(`${what}: ${reason}`);
}

/** Only for addresses inside this site. */
export const redirectTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

/** False when a browser says another website sent this. */
export function fromOurSite(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** Reads at most `limit` bytes; null when the body is longer. */
export async function readBody(req: Request, limit: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > limit) return null;
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

let warned = false;
/** The visitor's address, or null when there is none we can trust. */
export function visitorIp(req: Request): string | null {
  const header = clientIpHeader();
  if (!header && !warned && process.env.NODE_ENV === "production") {
    warned = true;
    console.warn("CLIENT_IP_HEADER is not set, so the limits per address are off. Limits per person still work.");
  }
  return (header && req.headers.get(header)?.trim()) || null;
}

/** The body as fields, or a ready-made refusal. */
export async function readFields(req: Request, limit: number): Promise<Record<string, unknown> | Response> {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const body = await readBody(req, limit);
  if (body === null) return fail(413, "too_large");
  try {
    const v: unknown = body ? JSON.parse(body) : {};
    if (typeof v === "object" && v !== null && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // Refused below.
  }
  return fail(400, "bad_request");
}

const hits = new Map<string, { count: number; resetsAt: number }>();
const MAX_KEYS = 10_000;

/**
 * Per-visitor limit held in memory, so each server instance counts separately. It slows abuse;
 * a firewall rule at the host is what stops a determined flood.
 */
export function limited(req: Request, name: string, max: number, windowMs = 60_000): boolean {
  const ip = visitorIp(req);
  // Without an address we can trust, one shared count would let anyone lock everyone out.
  return ip ? overLimit(`${name}|${network(ip)}`, max, windowMs) : false;
}

/** How many people behind one address (a school, an office, a phone carrier) can use the app at full speed at once. */
export const IP_CEILING = 20;

/**
 * For signed-in routes, before we know who is asking: a high ceiling per address that only stops floods.
 * The real limit is `tooFast`, counted per person.
 */
export const flooded = (req: Request, name: string, perPerson: number, windowMs = 60_000) =>
  limited(req, name, perPerson * IP_CEILING, windowMs);

/** The per-person limit of a signed-in route. Strangers have no ID, so `flooded` is what holds them back. */
export const tooFast = (name: string, userId: string | null | undefined, max: number, windowMs = 60_000) =>
  !!userId && overLimit(`${name}|${userId}`, max, windowMs);

/**
 * For signed-out visitors: counted per device, so people who share an address don't use up each other's turns.
 * Anyone can send a new device name, so `flooded` still holds the whole address back.
 */
export function tooFastDevice(req: Request, name: string, max: number, windowMs = 60_000): boolean {
  const ip = visitorIp(req);
  if (!ip) return false;
  const visit = req.headers.get(VISIT_HEADER) ?? "";
  const device = createHash("sha256").update(`${network(ip)}|${req.headers.get("user-agent") ?? ""}|${VISIT_ID.test(visit) ? visit : ""}`).digest("hex");
  return overLimit(`${name}|device|${device}`, max, windowMs);
}

/** One home or phone holds a whole /64 of IPv6 addresses, so count those as one visitor. */
export function network(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.split("::");
  const groups = head.split(":").filter(Boolean);
  if (tail !== undefined) {
    const end = tail.split(":").filter(Boolean);
    while (groups.length + end.length < 8) groups.push("0");
    groups.push(...end);
  }
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

/** Counts one use of `key` and says whether that is too many. */
export function overLimit(key: string, max: number, windowMs = 60_000): boolean {
  const time = Date.now();
  const entry = hits.get(key);
  if (entry && entry.resetsAt > time) return ++entry.count > max;
  if (hits.size >= MAX_KEYS) {
    for (const [k, v] of hits) if (v.resetsAt <= time) hits.delete(k);
    if (hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value!);
  }
  hits.delete(key);
  hits.set(key, { count: 1, resetsAt: time + windowMs });
  return false;
}

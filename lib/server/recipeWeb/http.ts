import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

/** The two things that touch the network, kept apart so tests can stand in for them. */

export async function addressesOf(host: string): Promise<string[]> {
  return (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
}

export interface PageAnswer {
  status: number;
  location: string | null;
  type: string;
  body: string;
}

const AGENT = "Mozilla/5.0 (compatible; EasyLeanRecipeImport/1.0; +https://easylean.app)";

/**
 * One GET to `address`, which the caller has already checked. The name is never looked up again, so a site can't answer
 * the check with a public address and the request with a private one. Follows no redirects and reads at most `maxBytes`
 * after unpacking.
 */
export function getPage(url: URL, address: string, maxBytes: number, signal: AbortSignal): Promise<PageAnswer> {
  const family = address.includes(":") ? 6 : 4;
  const pinned = ((_host, options, done) =>
    options.all ? done(null, [{ address, family }]) : done(null, address, family)) as LookupFunction;
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).request(url, {
      method: "GET",
      lookup: pinned,
      agent: false,
      signal,
      maxHeaderSize: 32_768,
      headers: { "User-Agent": AGENT, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9", "Accept-Encoding": "gzip, deflate, br" },
    }, (res) => {
      const status = res.statusCode ?? 0;
      const type = String(res.headers["content-type"] ?? "").toLowerCase();
      const answer = { status, location: res.headers.location ?? null, type };
      const stop = (body: string) => {
        resolve({ ...answer, body });
        res.destroy();
        req.destroy();
      };
      if (status !== 200 || !/html/.test(type)) return stop("");
      const packing = String(res.headers["content-encoding"] ?? "").trim().toLowerCase();
      const unpack = packing === "gzip" || packing === "x-gzip" ? createGunzip() : packing === "br" ? createBrotliDecompress() : packing === "deflate" ? createInflate() : null;
      const stream: Readable = unpack ? res.pipe(unpack) : res;
      const chunks: Buffer[] = [];
      let size = 0;
      const text = () => {
        const bytes = Buffer.concat(chunks).subarray(0, maxBytes);
        const charset = /charset=["']?([\w-]+)/.exec(type)?.[1] ?? /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString("latin1"))?.[1] ?? "utf-8";
        try {
          return new TextDecoder(charset).decode(bytes);
        } catch {
          return new TextDecoder().decode(bytes);
        }
      };
      stream.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size >= maxBytes) {
          stream.removeAllListeners("data");
          stop(text());
        }
      });
      stream.on("end", () => resolve({ ...answer, body: text() }));
      stream.on("error", reject);
      res.on("error", reject);
      res.on("aborted", () => reject(new Error("The page stopped half way")));
    });
    req.on("error", reject);
    req.end();
  });
}

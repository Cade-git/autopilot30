import { isIP } from "node:net";
import { readPageLink } from "@/lib/recipeLink";
import { isPublicAddress } from "./address";
import { addressesOf, getPage } from "./http";

const MAX_REDIRECTS = 3;
const MAX_BYTES = 2 * 1024 * 1024;
export const PAGE_TIMEOUT_MS = 8_000;

/** `blocked`: the address is not one we open. `refused`: the site said no. `failed`: it didn't answer, or it isn't a page. */
export type PageProblem = "blocked" | "refused" | "not_found" | "failed";

/** The page's HTML, or why there is none. Every hop is checked again: its shape, then every address its name leads to. */
export async function openPage(link: string): Promise<{ html: string; url: string; host: string } | { problem: PageProblem }> {
  const signal = AbortSignal.timeout(PAGE_TIMEOUT_MS);
  let next = readPageLink(link);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!next || isIP(next.host)) return { problem: "blocked" };
      const url = new URL(next.url);
      const addresses = await withSignal(addressesOf(url.hostname), signal);
      if (!addresses.length || !addresses.every(isPublicAddress)) return { problem: "blocked" };
      const page = await getPage(url, addresses[0], MAX_BYTES, signal);
      if (page.status >= 300 && page.status < 400 && page.location) {
        next = readPageLink(new URL(page.location, url).href);
        continue;
      }
      if ([401, 402, 403, 429, 451, 503].includes(page.status)) return { problem: "refused" };
      if (page.status === 404 || page.status === 410) return { problem: "not_found" };
      if (page.status !== 200 || !page.body) return { problem: "failed" };
      return { html: page.body, url: next.url, host: next.host };
    }
  } catch {
    // Unknown name, timeout, broken connection. The address is not logged.
  }
  return { problem: "failed" };
}

function withSignal<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    work.then(resolve, reject);
  });
}

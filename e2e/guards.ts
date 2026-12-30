import type { APIRequestContext, APIResponse, BrowserContext, Page } from "@playwright/test";

export const BYPASS_HEADER = "x-vercel-protection-bypass";
export const BYPASS_COOKIE_HEADER = "x-vercel-set-bypass-cookie";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const SAFE_API_METHODS = new Set(["GET", "HEAD"]);

export function assertReadOnlyApiMethod(method: string, url: string): void {
  const verb = method.toUpperCase();
  if (!SAFE_API_METHODS.has(verb)) {
    throw new Error(`Read-only smoke blocked ${verb} ${url}`);
  }
}

export function stripBypassHeaders(headers: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (lower === BYPASS_HEADER || lower === BYPASS_COOKIE_HEADER) continue;
    next[key] = value;
  }
  return next;
}

export function headersForOrigin(
  requestUrl: string,
  targetOrigin: string,
  secret: string | undefined,
  incoming: Record<string, string> = {},
): Record<string, string> {
  const headers = stripBypassHeaders(incoming);
  if (secret && new URL(requestUrl).origin === targetOrigin) {
    headers[BYPASS_HEADER] = secret;
    headers[BYPASS_COOKIE_HEADER] = "true";
  }
  return headers;
}

export type GuardState = {
  blocked: string[];
};

async function attachPageGuards(
  context: BrowserContext,
  page: Page,
  targetOrigin: string,
  secret: string | undefined,
  state: GuardState,
): Promise<void> {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
  cdp.on("Fetch.requestPaused", (event) => {
    void (async () => {
      const method = event.request.method.toUpperCase();
      if (!SAFE_METHODS.has(method)) {
        state.blocked.push(`${method} ${event.request.url}`);
        await cdp.send("Fetch.failRequest", { requestId: event.requestId, errorReason: "Aborted" });
        return;
      }
      const headers = Object.entries(
        headersForOrigin(event.request.url, targetOrigin, secret, event.request.headers as Record<string, string>),
      ).map(([name, value]) => ({ name, value }));
      await cdp.send("Fetch.continueRequest", { requestId: event.requestId, headers });
    })().catch(() => {});
  });
}

/** Intercept every redirect hop. Playwright route.continue() does not re-enter on 30x. */
export async function installSmokeGuards(
  context: BrowserContext,
  targetOrigin: string,
  secret: string | undefined,
  state: GuardState,
): Promise<(page: Page) => Promise<void>> {
  const pending = new WeakMap<Page, Promise<void>>();
  const attach = (page: Page) => {
    const existing = pending.get(page);
    if (existing) return existing;
    const ready = attachPageGuards(context, page, targetOrigin, secret, state);
    pending.set(page, ready);
    return ready;
  };
  context.on("page", (page) => {
    void attach(page);
  });
  await Promise.all(context.pages().map((page) => attach(page)));
  return attach;
}

/** Local self-test helper. Specs must not open their own request contexts. */
export async function probeLocalApiRedirect(target: string, secret: string): Promise<void> {
  const { request } = await import("@playwright/test");
  const inner = await request.newContext();
  try {
    await fetchTargetOrigin(inner, `${target}/start`, new URL(target).origin, secret);
  } finally {
    await inner.dispose();
  }
}

export async function fetchTargetOrigin(
  request: APIRequestContext,
  url: string,
  targetOrigin: string,
  secret: string | undefined,
  options: Parameters<APIRequestContext["fetch"]>[1] = {},
): Promise<APIResponse> {
  const follow = options.maxRedirects !== 0;
  const method = (options.method ?? "GET").toUpperCase();
  assertReadOnlyApiMethod(method, url);
  let current = url;
  let hops = 0;
  while (hops < 10) {
    const headers = headersForOrigin(current, targetOrigin, secret, (options.headers ?? {}) as Record<string, string>);
    const response = await request.fetch(current, { ...options, method, headers, maxRedirects: 0 });
    if (!follow) return response;
    const status = response.status();
    const location = response.headers()["location"];
    if (status < 300 || status >= 400 || !location) return response;
    current = new URL(location, current).toString();
    hops += 1;
  }
  throw new Error(`Too many redirects for ${url}`);
}

import { test as base, expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { headersForUrl, smokeBaseUrl } from "./env";

type Watch = {
  consoleErrors: string[];
  failedRequests: string[];
  mutatingRequests: string[];
};

async function fetchWithOriginBypass(
  inner: APIRequestContext,
  method: "get" | "head" | "fetch",
  url: string,
  options: Parameters<APIRequestContext["fetch"]>[1] = {},
): Promise<APIResponse> {
  const follow = options.maxRedirects !== 0;
  let current = new URL(url, smokeBaseUrl()).toString();
  let hops = 0;
  while (hops < 10) {
    const headers = headersForUrl(current, (options.headers ?? {}) as Record<string, string>);
    const response = await inner.fetch(current, {
      ...options,
      method: method === "fetch" ? options.method : method.toUpperCase(),
      headers,
      maxRedirects: 0,
    });
    if (!follow) return response;
    const status = response.status();
    if (status < 300 || status >= 400) return response;
    const location = response.headers()["location"];
    if (!location) return response;
    current = new URL(location, current).toString();
    hops += 1;
  }
  throw new Error(`Too many redirects for ${url}`);
}

function scopedRequest(inner: APIRequestContext): APIRequestContext {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (prop === "get" || prop === "head" || prop === "fetch") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
          fetchWithOriginBypass(target, prop, url, options);
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export const test = base.extend<{ watch: Watch }>({
  context: async ({ context }, provide) => {
    await context.route("**/*", async (route) => {
      const request = route.request();
      await route.continue({ headers: headersForUrl(request.url(), request.headers()) });
    });
    await provide(context);
  },
  request: async ({ playwright }, provide) => {
    const inner = await playwright.request.newContext({ baseURL: smokeBaseUrl() });
    await provide(scopedRequest(inner));
    await inner.dispose();
  },
  watch: async ({ page }, provide) => {
    const origin = new URL(smokeBaseUrl()).origin;
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    const mutatingRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
    });
    page.on("request", (req) => {
      const method = req.method().toUpperCase();
      if (method === "GET" || method === "HEAD") return;
      mutatingRequests.push(`${method} ${req.url()}`);
    });
    page.on("response", (res) => {
      const url = res.url();
      if (!url.startsWith(origin)) return;
      const status = res.status();
      if (status === 401) return;
      if (status >= 400) failedRequests.push(`${status} ${url}`);
    });
    page.on("requestfailed", (req) => {
      const url = req.url();
      if (!url.startsWith(origin)) return;
      const reason = req.failure()?.errorText ?? "failed";
      if (/ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(reason)) return;
      failedRequests.push(`${reason} ${url}`);
    });

    await provide({ consoleErrors, failedRequests, mutatingRequests });
  },
});

export { expect };

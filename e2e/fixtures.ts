import { test as base, expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { bypassSecret, smokeBaseUrl } from "./env";
import { fetchTargetOrigin, installSmokeGuards, type GuardState } from "./guards";

type Watch = {
  consoleErrors: string[];
  failedRequests: string[];
};

function targetOrigin(): string {
  return new URL(smokeBaseUrl()).origin;
}

const WRITE_METHODS = new Set(["post", "put", "patch", "delete"]);

function scopedRequest(inner: APIRequestContext, blocked: string[]): APIRequestContext {
  const origin = targetOrigin();
  const secret = bypassSecret();
  const call = (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
    fetchTargetOrigin(inner, new URL(url, smokeBaseUrl()).toString(), origin, secret, options);
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && WRITE_METHODS.has(prop)) {
        return (url: string) => {
          const absolute = new URL(url, smokeBaseUrl()).toString();
          blocked.push(`${prop.toUpperCase()} ${absolute}`);
          throw new Error(`Read-only smoke blocked ${prop.toUpperCase()} ${absolute}`);
        };
      }
      if (prop === "get" || prop === "head") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
          call(url, { ...options, method: prop.toUpperCase() });
      }
      if (prop === "fetch") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) => {
          const method = (options?.method ?? "GET").toUpperCase();
          if (method !== "GET" && method !== "HEAD") {
            const absolute = new URL(url, smokeBaseUrl()).toString();
            blocked.push(`${method} ${absolute}`);
            throw new Error(`Read-only smoke blocked ${method} ${absolute}`);
          }
          return call(url, options);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export const test = base.extend<{ watch: Watch; readOnly: GuardState & { attach: (page: import("@playwright/test").Page) => Promise<void> } }>({
  readOnly: [
    async ({ context }, provide) => {
      const state: GuardState & { attach: (page: import("@playwright/test").Page) => Promise<void> } = {
        blocked: [],
        attach: async () => {},
      };
      state.attach = await installSmokeGuards(context, targetOrigin(), bypassSecret(), state);
      await provide(state);
      expect(state.blocked, `non-GET requests were aborted: ${state.blocked.join(" | ")}`).toEqual([]);
    },
    { auto: true },
  ],
  page: async ({ page, readOnly }, provide) => {
    await readOnly.attach(page);
    await provide(page);
  },
  request: async ({ playwright, readOnly }, provide) => {
    const inner = await playwright.request.newContext({ baseURL: smokeBaseUrl() });
    await provide(scopedRequest(inner, readOnly.blocked));
    await inner.dispose();
  },
  watch: async ({ page }, provide) => {
    const origin = targetOrigin();
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      consoleErrors.push(err.message);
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

    await provide({ consoleErrors, failedRequests });
  },
});

export { expect };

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

function scopedRequest(inner: APIRequestContext): APIRequestContext {
  const origin = targetOrigin();
  const secret = bypassSecret();
  const call = (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) =>
    fetchTargetOrigin(inner, new URL(url, smokeBaseUrl()).toString(), origin, secret, options);
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (prop === "get" || prop === "head" || prop === "fetch") {
        return (url: string, options?: Parameters<APIRequestContext["fetch"]>[1]) => call(url, options);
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
  request: async ({ playwright }, provide) => {
    const inner = await playwright.request.newContext({ baseURL: smokeBaseUrl() });
    await provide(scopedRequest(inner));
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

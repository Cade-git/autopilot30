import { test as base, expect, type APIRequestContext } from "@playwright/test";
import { bypassSecret, smokeBaseUrl } from "./env";
import { installSmokeGuards, type GuardState } from "./guards";
import { scopedRequest } from "./requestGuard";

type Watch = {
  consoleErrors: string[];
  failedRequests: string[];
};

function targetOrigin(): string {
  return new URL(smokeBaseUrl()).origin;
}

function replaceRequest(owner: { request: APIRequestContext }, guarded: APIRequestContext) {
  Object.defineProperty(owner, "request", { configurable: true, value: guarded });
}

export const test = base.extend<{ watch: Watch; readOnly: GuardState & { attach: (page: import("@playwright/test").Page) => Promise<void> } }>({
  readOnly: [
    async ({ context }, provide) => {
      const state: GuardState & { attach: (page: import("@playwright/test").Page) => Promise<void> } = {
        blocked: [],
        attach: async () => {},
      };
      state.attach = await installSmokeGuards(context, targetOrigin(), bypassSecret(), state);
      replaceRequest(context, scopedRequest(context.request, state.blocked, smokeBaseUrl(), bypassSecret()));
      await provide(state);
      expect(state.blocked, `non-GET requests were aborted: ${state.blocked.join(" | ")}`).toEqual([]);
    },
    { auto: true },
  ],
  page: async ({ page, readOnly }, provide) => {
    await readOnly.attach(page);
    replaceRequest(page, scopedRequest(page.request, readOnly.blocked, smokeBaseUrl(), bypassSecret()));
    await provide(page);
  },
  request: async ({ playwright, readOnly }, provide) => {
    const inner = await playwright.request.newContext({ baseURL: smokeBaseUrl() });
    await provide(scopedRequest(inner, readOnly.blocked, smokeBaseUrl(), bypassSecret()));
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

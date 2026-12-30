import { test as base, expect } from "@playwright/test";
import { smokeBaseUrl } from "./env";

type Watch = {
  consoleErrors: string[];
  failedRequests: string[];
};

export const test = base.extend<{ watch: Watch }>({
  watch: async ({ page }, provide) => {
    const origin = new URL(smokeBaseUrl()).origin;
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

import { defineConfig } from "@playwright/test";
import { SKIP_PROTECTED_PREVIEW, bypassSecret, shouldSkipProtectedPreview, smokeBaseUrl } from "./env";

const baseURL = smokeBaseUrl();
if (shouldSkipProtectedPreview()) {
  console.log(SKIP_PROTECTED_PREVIEW);
}

const hideArtifacts = !!bypassSecret();

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  globalTimeout: 180_000,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "../playwright-report" }],
  ],
  outputDir: "../test-results",
  use: {
    baseURL,
    // Bypass headers are added per request in fixtures, and only for SMOKE_BASE_URL's origin.
    trace: hideArtifacts ? "off" : "on-first-retry",
    screenshot: hideArtifacts ? "off" : "only-on-failure",
    video: "off",
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    // No smoke spec needs the service worker. Blocking it keeps SW POSTs off the network.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "mobile",
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "desktop",
      testMatch: /landing\.spec\.ts/,
      use: {
        browserName: "chromium",
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});

import { defineConfig, devices } from "playwright/test";

const production = process.env.E2E_PROD === "1";

export default defineConfig({
  testDir: "./e2e",
  // *.test.ts files in e2e/ are Bun unit tests (bun:test), not Playwright specs.
  testMatch: "**/*.spec.ts",
  outputDir: "e2e/results/artifacts",
  reporter: process.env.CI ? [["html", { open: "never" }]] : "list",
  workers: 1,
  timeout: 120_000,
  use: { baseURL: "http://localhost:5199", trace: "retain-on-failure", actionTimeout: 8000 },
  webServer: {
    command: production ? "bun e2e/serve-dist.ts" : "bun run dev --port 5199 --strictPort --force",
    url: "http://localhost:5199",
    reuseExistingServer: !production && process.env.E2E_REUSE_SERVER === "1",
  },
  projects: [
    {
      name: "perf",
      grep: /@perf/,
      dependencies: ["desktop", "pixel-7", "webkit-iphone"],
      workers: 1,
      fullyParallel: false,
      use: { browserName: "chromium", viewport: { width: 1440, height: 900 }, hasTouch: true },
    },
    {
      name: "desktop",
      grepInvert: /phone gestures|@perf/,
      use: { browserName: "chromium", viewport: { width: 1440, height: 900 }, hasTouch: true },
    },
    {
      name: "pixel-7",
      grep: /landing|editor startup|1000 pages|phone gestures/,
      grepInvert: /@perf/,
      use: { ...devices["Pixel 7"], browserName: "chromium" },
    },
    {
      name: "webkit-iphone",
      grep: /landing|editor startup|1000 pages|phone gestures/,
      grepInvert: /@perf/,
      use: { ...devices["iPhone 14"], browserName: "webkit" },
    },
  ],
});

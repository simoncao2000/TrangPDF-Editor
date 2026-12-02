import { resolve } from "node:path";
import { defineConfig } from "playwright/test";
import config from "../../playwright.config";

// Trang owns the web server so it can verify listener identity and clean up on signals.
export default defineConfig({
  ...config,
  testDir: resolve(import.meta.dir, "../../e2e"),
  webServer: undefined,
  use: { ...config.use, baseURL: process.env.TRANG_E2E_URL },
});

import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 3317);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e-results.json" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    video: process.env.E2E_VIDEO ? { mode: "on", size: { width: 1440, height: 900 } } : "off",
    launchOptions: process.env.E2E_VIDEO ? { slowMo: 220 } : {},
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile/ },
  ],
  webServer: [
    ...(process.env.E2E_AI_PROVIDER ? [{ command: "node tests/e2e/mock-llm.mjs", url: "http://127.0.0.1:3418/health", reuseExistingServer: false, timeout: 30_000 }] : []),
    {
    command: `node scripts/start.mjs`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
      env: { PORT: String(PORT), HOSTNAME: "127.0.0.1", DATABASE_PATH: "test-results/e2e.db", AI_PROVIDER: process.env.E2E_AI_PROVIDER || "demo", AI_BASE_URL: process.env.E2E_AI_BASE_URL || "", AI_MODEL: process.env.E2E_AI_MODEL || "" },
  },
  ],
});

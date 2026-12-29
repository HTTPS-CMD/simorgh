import { defineConfig } from "@playwright/test";

/** Needs a running backend and frontend with the demo data (docs/TESTING.md). It writes orders and payments, so never aim it at production. */
export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/teardown.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 2,
  fullyParallel: true,
  reporter: "list",
  outputDir: "test-results",
  use: { actionTimeout: 20_000, baseURL: process.env.E2E_URL ?? "http://localhost:3100", channel: "chrome", locale: "fa-IR", viewport: { width: 1360, height: 900 }, trace: "retain-on-failure", screenshot: "only-on-failure" },
});

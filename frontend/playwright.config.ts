import { defineConfig } from "@playwright/test";

/** Needs a running backend and frontend with the demo data (docs/TESTING.md). It writes orders and payments, so never aim it at production. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  reporter: "list",
  outputDir: "test-results",
  use: { actionTimeout: 8_000, baseURL: process.env.E2E_URL ?? "http://localhost:3100", channel: "chrome", locale: "fa-IR", viewport: { width: 1360, height: 900 }, trace: "retain-on-failure", screenshot: "only-on-failure" },
});

import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  timeout: 30_000,
  expect: {
    timeout: 10_000
  },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    ...(process.env.CI ? {} : { channel: "chrome" })
  },
  ...(process.env.CI
    ? {
        webServer: {
          command: "npm --prefix ../../frontend run start -- -H 127.0.0.1 -p 3000",
          url: "http://127.0.0.1:3000",
          reuseExistingServer: false,
          timeout: 60_000
        }
      }
    : {})
});

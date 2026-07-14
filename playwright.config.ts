import { defineConfig, devices } from "@playwright/test";

const port = Number.parseInt(process.env.PLAYWRIGHT_PORT ?? "3100", 10);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium-operator",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_SERVER_COMMAND ?? `npm run dev -- -p ${port}`,
    url: baseURL,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? "./playwright-e2e.db",
      STADIUMOPS_DEMO_MODE: "true",
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

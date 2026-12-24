import { defineConfig, devices } from "@playwright/test";

const isCi = Boolean(process.env.CI);
const port = Number.parseInt(process.env.PLAYWRIGHT_PORT ?? "3100", 10);
const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL?.replace(/\/$/, "");
const baseURL = externalBaseURL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  workers: isCi ? 1 : undefined,
  globalTimeout: 5 * 60_000,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: isCi
          ? `npm run start -- --hostname 127.0.0.1 --port ${port}`
          : `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
        url: baseURL,
        reuseExistingServer: !isCi,
        timeout: 120_000,
        env: {
          NEXT_PUBLIC_SUPABASE_URL: "https://placeholder.supabase.co",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder-publishable-key",
          SUPABASE_URL: "https://placeholder.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "placeholder-service-role-key",
          ...(isCi ? {} : { TWIGGY_NEXT_DIST_DIR: ".next-playwright" }),
        },
      },
});

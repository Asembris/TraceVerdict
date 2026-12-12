import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:3100";

export default defineConfig({
  testMatch: ["inspect.spec.ts", "accessibility.spec.ts"],
  forbidOnly: !!process.env.CI,
  workers: 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: url,
    browserName: "chromium",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url,
  },
});

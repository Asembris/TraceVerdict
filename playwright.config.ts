import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:3100";

export default defineConfig({
  testMatch: "inspect.spec.ts",
  use: { baseURL: url, browserName: "chromium" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url,
  },
});

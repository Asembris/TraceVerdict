import { defineConfig } from "@playwright/test";

// Explicit opt-in. No local server, saved login, deployment bypass or API credentials.
export default defineConfig({
  testMatch: "production.spec.ts",
  use: {
    baseURL: "https://traceverdict.vercel.app",
    browserName: "chromium",
    serviceWorkers: "block",
    reducedMotion: "no-preference",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});

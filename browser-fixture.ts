import { expect, test as base } from "@playwright/test";

// Page-specific mocks take precedence over this context-wide guard.
export const test = base.extend({
  context: async ({ context, baseURL }, run) => {
    const blocked: string[] = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL && !url.pathname.startsWith("/api/")) return route.continue();
      blocked.push(url.origin + url.pathname);
      return route.abort();
    });
    await run(context);
    expect(blocked, "Unexpected external or unmocked API requests").toEqual([]);
  },
});

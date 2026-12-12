import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { test } from "./browser-fixture";

test.use({ reducedMotion: "reduce" });

async function scan(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  if (violations.length) {
    await test.info().attach(state + ".json", {
      body: JSON.stringify(violations, null, 2), contentType: "application/json",
    });
  }
  expect.soft(violations.flatMap(rule => rule.nodes.map(node =>
    [rule.id, node.target, node.failureSummary],
  )), state).toEqual([]);
}

for (const [name, path, width] of [["Kubernetes", "/", 1280], ["Berkeley", "/berkeley", 390]] as const) {
  test(name + " · keyboard access and WCAG A/AA checks", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await scan(page, "saved-verdict");

    const inspect = page.getByRole("button", { name: "Inspect evidence" });
    await inspect.press("Enter");
    await expect(inspect).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#evidence")).toBeVisible();
    await inspect.press("Tab");
    await expect(page.getByRole("link", { name: /Open public source .*S2/ })).toBeFocused();
    await scan(page, "expanded-evidence");

    await page.getByRole("button", { name: "Simple diff" }).press("Space");
    const first = page.getByRole("list", { name: "Simple diff changes" }).locator("details").first();
    await first.locator("summary").press("Enter");
    await expect(first).toHaveAttribute("open", "");
    await scan(page, "expanded-diff");
  });
}

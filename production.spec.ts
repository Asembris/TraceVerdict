import { expect, type Locator } from "@playwright/test";
import { test } from "./browser-fixture";

const cases = [
  { name: "Kubernetes", verdict: "Contradiction", answer: "stable/GA",
    line: "0343", record: "New features in Alpha" },
  { name: "Berkeley", verdict: "Supported correction", answer: "Not adopted",
    line: "0459", record: "Item 24 removed from the agenda by the City Manager" },
];

test("signed-out visitors can verify both saved verdicts from the production domain", async ({ page, hasTouch }) => {
  const activate = (target: Locator) => hasTouch ? target.tap() : target.click();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  const intro = page.getByRole("dialog", { name: /read Alpha.*stable\/GA/ });
  await expect(intro).toBeVisible();
  await expect(intro).toHaveAttribute("data-ready", "true");
  await expect(intro).toBeHidden({ timeout: 7500 });

  for (const { name, verdict, answer, line, record } of cases) {
    await test.step(name, async () => {
      const runs = page.getByRole("navigation", { name: "Saved runs" });
      if (name === "Berkeley") await activate(runs.getByRole("link", { name }));
      await expect(page.getByRole("heading", { name: verdict, exact: true })).toBeVisible();
      await expect(page.getByTestId("agent-statement")).toContainText(answer);
      await activate(page.getByRole("button", { name: new RegExp("^" + line) }));
      const logged = page.locator("#evidence-line-" + line);
      await expect(logged).toBeFocused();
      await expect(logged).toBeInViewport();
      await expect(logged).toContainText(record);
      await expect(page.getByRole("link", { name: /Open public source .*S2/ })).toHaveAttribute("href", /^https:/);

      const footer = page.locator("footer.colophon");
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toHaveAttribute("data-seen", "true");
      await expect(footer.getByRole("navigation", { name: "Footer cases" }).getByRole("link")).toHaveCount(2);
      await activate(footer.getByRole("link", { name: "View this run’s trace" }));
      await expect(page).toHaveURL(/#trace$/);
      await expect(page.getByRole("heading", { name: "Trace messages" })).toBeInViewport();
      await activate(footer.getByRole("button", { name: "Back to the verdict" }));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.locator("main")).toBeFocused();
    });
  }
  expect(errors).toEqual([]);
});

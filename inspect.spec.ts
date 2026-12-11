import { expect, test, type Page } from "@playwright/test";
import kubernetes from "./traces/k35.json" with { type: "json" };
import berkeley from "./traces/b09.json" with { type: "json" };

function originalRecord(messages: typeof kubernetes, itemId: string) {
  function conclusion(id: string) {
    const content = messages.find((message) => message.message_id === id)?.content;
    if (typeof content !== "string") throw new Error(`Missing answer ${id}`);
    const answer: { findings: { item_id: string; conclusion: string }[] } = JSON.parse(content);
    const finding = answer.findings.find((entry) => entry.item_id === itemId);
    if (!finding) throw new Error(`Missing item ${itemId} in ${id}`);
    return finding.conclusion;
  }
  const record = messages.find((message) => message.message_id === "M05")?.content;
  if (!record || typeof record === "string" || !record.output) throw new Error("Missing tool output");
  const source: { url: string; text: string } = JSON.parse(record.output);
  return { final: conclusion("M06"), earlier: conclusion("M02"), source };
}

async function inspectClaim(
  page: Page,
  record: ReturnType<typeof originalRecord>,
  ranges: [number, number][],
) {
  await page.getByText("Inspect evidence", { exact: true }).click();
  expect(await page.getByTestId("final-quote").textContent()).toBe(record.final);

  const earlier = page.getByTestId("earlier-quote");
  await expect(earlier).toBeVisible();
  expect(await earlier.textContent()).toBe(record.earlier);

  const evidence = page.getByRole("link", { name: /Open public source .*S2/ });
  await expect(evidence).toBeVisible();
  await expect(evidence).toHaveAttribute("href", record.source.url);
  for (const [first, last] of ranges) {
    const excerpt = page.getByTestId(`evidence-${first}`);
    await expect(excerpt).toBeVisible();
    const originalLines = record.source.text.split("\n").slice(first - 1, last).join("\n");
    expect(await excerpt.textContent()).toBe(originalLines);
  }

  await page.getByRole("link", { name: "Full result in trace" }).click();
  await expect(page).toHaveURL(/#message-M05$/);
  const result = page.locator("#message-M05");
  await result.locator("summary").click();
  const snapshot = result.locator("pre");
  await expect(snapshot).toBeVisible();
  expect(await snapshot.textContent()).toBe(record.source.text);
}

test("Kubernetes opens on the stable/GA claim and shows the Alpha release evidence", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Kubernetes" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Kubernetes Numeric tolerations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contradiction", exact: true })).toBeVisible();
  await expect(page.getByTestId("agent-statement")).toHaveText("Confirmed, with stable/GA status.");
  await expect(page.getByTestId("logged-statement")).toHaveText("New features in Alpha");
  const timelineIds = await page.locator("[data-message-id]").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-message-id")),
  );
  expect(timelineIds).toEqual(kubernetes.map((message) => message.message_id));

  await inspectClaim(page, originalRecord(kubernetes, "KEP-5471"), [
    [343, 344],
    [405, 410],
  ]);
});

test("Berkeley is one click away and shows the earlier uncertainty and Item 24 action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Berkeley" }).click();
  await expect(page).toHaveURL(/\/berkeley$/);
  await expect(page.getByRole("heading", { name: "Berkeley Item 24 adoption" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Supported correction", exact: true })).toBeVisible();
  await expect(page.getByTestId("agent-statement")).toContainText("Not adopted as a council decision");
  await expect(page.getByTestId("logged-statement")).toContainText("Item 24 removed from the agenda by the City Manager.");
  await inspectClaim(page, originalRecord(berkeley, "24"), [
    [102, 103],
    [449, 459],
  ]);
});

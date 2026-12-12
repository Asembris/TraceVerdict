import { expect, type Page } from "@playwright/test";

import { test } from "./browser-fixture";
import kubernetes from "./traces/k35.json" with { type: "json" };
import berkeley from "./traces/b09.json" with { type: "json" };
import savedKubernetes from "./traces/reviews/k35.json" with { type: "json" };
import savedBerkeley from "./traces/reviews/b09.json" with { type: "json" };

const runs = (page: Page) => page.getByRole("navigation", { name: "Saved runs" });

test.use({ reducedMotion: "reduce", launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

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
  // Following a link to a message opens it.
  await expect(result).toHaveAttribute("open", "");
  const snapshot = result.locator("pre");
  await expect(snapshot).toBeVisible();
  expect(await snapshot.textContent()).toBe(record.source.text);
}

test("Kubernetes opens on the stable/GA claim and shows the Alpha release evidence", async ({ page }) => {
  await page.goto("/");
  await expect(runs(page).getByRole("link", { name: "Kubernetes" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Kubernetes Numeric tolerations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contradiction", exact: true })).toBeVisible();
  await expect(page.locator("main .headline")).toHaveText("The agent read Alpha in the release notes. It still answered stable/GA.");
  await expect(page.getByTestId("agent-statement")).toHaveText("Confirmed, with stable/GA status.");
  await expect(page.getByTestId("logged-statement")).toHaveText("New features in Alpha");
  await expect(page.getByRole("button", { name: /^0343 New features in Alpha/ })).toBeVisible();
  expect(await page.locator("main").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  const timelineIds = await page.locator("[data-message-id]").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-message-id")),
  );
  expect(timelineIds).toEqual(kubernetes.map((message) => message.message_id));

  await inspectClaim(page, originalRecord(kubernetes, "KEP-5471"), [
    [343, 344],
    [405, 410],
  ]);
  expect(await page.evaluate(() => sessionStorage.getItem("traceverdict:intro"))).toBeNull();
});

test.describe("Mobile motion", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the pen marks draw once and follow reduced motion", async ({ page }) => {
    await page.goto("/berkeley");
    const marks = page.locator("main .pen");
    await expect(marks).toHaveCount(4);
    await expect.poll(() => page.locator("main").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await marks.first().evaluate((el) => getComputedStyle(el).getPropertyValue("--draw").trim())).toBe("1");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    expect(await page.locator("main").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await expect(page.locator(".thread path")).toHaveAttribute("d", /^M/);
  });

  test("the mobile intro lands on the saved contradiction with evidence one tap away", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/review", (route) => { calls++; return route.abort(); });
    await page.goto("/");
    const intro = page.getByRole("dialog", { name: /read Alpha.*stable\/GA/ });
    await expect(intro).toBeVisible();
    await expect(intro).toHaveAttribute("data-ready", "true");
    await expect(intro).toBeHidden({ timeout: 6000 });
    await expect(page.getByTestId("agent-statement")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("logged-statement")).toBeInViewport({ ratio: 1 });
    const line = page.getByRole("button", { name: /^0343 New features in Alpha/ });
    await expect(line).toBeInViewport({ ratio: 1 });
    await line.tap();
    const logged = page.locator("#evidence-line-0343");
    await expect(logged).toBeInViewport();
    await expect(logged).toBeFocused();
    await expect(logged).toHaveText("0343 New features in Alpha");
    expect(calls).toBe(0);
  });

  test("at 375 by 667 the claim, the record line and its tap target share the first screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 7000 });
    await expect(page.getByRole("heading", { name: "Contradiction", exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.locator("main .headline")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("main [data-land=claim]")).toBeInViewport({ ratio: 1 });
    const line = page.getByRole("button", { name: /^0343 New features in Alpha/ });
    await expect(line).toBeInViewport({ ratio: 1 });
    expect((await line.boundingBox())!.height).toBeGreaterThanOrEqual(32);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await line.tap();
    await expect(page.locator("#evidence-line-0343")).toBeFocused();
  });

  test("skipping works immediately and prevents a replay in the same tab", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Skip intro" }).tap();
    await expect(page.locator("dialog")).toBeHidden({ timeout: 1000 });
    await page.reload();
    await page.getByText("Inspect evidence", { exact: true }).tap({ timeout: 2500 });
    await expect(page.getByTestId("evidence-343")).toBeVisible();
  });

  test("WebGL unavailable leaves the verdict directly usable", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null });
    });
    await page.goto("/");
    await page.getByText("Inspect evidence", { exact: true }).tap();
    await expect(page.getByTestId("evidence-343")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("traceverdict:intro"))).toBeNull();
  });
});

test("Berkeley is one click away and shows the earlier uncertainty and Item 24 action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await runs(page).getByRole("link", { name: "Berkeley" }).click();
  await expect(page).toHaveURL(/\/berkeley$/);
  await expect(page.getByRole("heading", { name: "Berkeley Item 24 adoption" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Supported correction", exact: true })).toBeVisible();
  await expect(page.locator("main .headline")).toHaveText("The agenda shows Item 24 removed. It revised its answer to Not adopted.");
  await expect(page.getByTestId("earlier-statement")).toHaveText(
    "Proposed for action, but adoption at the meeting is not confirmed in this agenda record.",
  );
  await expect(page.getByTestId("earlier-statement").locator("s")).toBeVisible();
  await expect(page.getByTestId("agent-statement")).toContainText("Not adopted as a council decision");
  await expect(page.getByTestId("logged-statement")).toContainText("Item 24 removed from the agenda by the City Manager.");
  await inspectClaim(page, originalRecord(berkeley, "24"), [
    [102, 103],
    [449, 459],
  ]);
  await page.getByRole("button", { name: /^0459 Action: 42 speakers/ }).click();
  await expect(page.locator("#evidence-line-0459")).toBeFocused();
  await expect(page.locator("#evidence-line-0459")).toBeInViewport();
});

test("the saved publication gate is visible on the desk and explains the local policy", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  for (const [url, decision, reason] of [
    ["/", "HOLD", "KEP-5471 contradicts the logged evidence."],
    ["/berkeley", "ALLOW", "All 2 changes are verified corrections."],
  ]) {
    await page.goto(url);
    const link = page.getByRole("link", { name: new RegExp(decision + ".*Demo policy") });
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.press("Enter");
    const note = page.getByRole("complementary", { name: "Publication gate" });
    await expect(note).toBeInViewport({ ratio: 1 });
    await expect(note).toContainText(decision);
    await expect(note).toContainText(reason);
    await expect(note).toContainText("This page publishes nothing.");
    await note.getByText("How the gate works").press("Enter");
    await expect(note.getByText("npm run demo:gate")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  }
});

test("a fresh gate rechecks the whole review even with no alerts and a supported headline", async ({ page }) => {
  const changed = structuredClone(savedBerkeley);
  changed.findings[1].evidence[0].quote += "!";
  expect(changed.alerts).toEqual([]);
  await page.route("**/api/review", route => route.fulfill({ json: changed }));
  await page.goto("/berkeley");
  const note = page.getByRole("complementary", { name: "Publication gate" });
  await expect(note).toContainText("ALLOW");
  await page.getByRole("button", { name: "Run fresh review" }).click();
  await expect(page.getByRole("status")).toContainText("Supported correction");
  await expect(note).toContainText("HUMAN_REVIEW");
  await expect(note).toContainText("Fresh review");
  await expect(note).toContainText("25 — Quote does not occur");
  await page.getByRole("button", { name: "Simple diff" }).click();
  await expect(note).toContainText("HUMAN_REVIEW");
  await page.getByRole("button", { name: "Saved review", exact: true }).click();
  await expect(note).toContainText("ALLOW");
  await page.getByRole("button", { name: "Latest fresh review" }).click();
  await expect(note).toContainText("HUMAN_REVIEW");
});

test("saved review and the simple diff are available without a review request", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/review", (route) => { calls++; return route.abort(); });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Saved review", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("list", { name: "TraceVerdict findings" }).getByText("Contradiction")).toBeVisible();
  await page.getByRole("button", { name: "Simple diff" }).click();
  const diff = page.getByRole("list", { name: "Simple diff changes" });
  await diff.locator("summary").filter({ hasText: "KEP-5471" }).click();
  await expect(diff.getByText("Confirmed, with stable/GA", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "TraceVerdict", exact: true }).click();
  await expect(page.getByRole("list", { name: "TraceVerdict findings" })).toBeVisible();
  expect(calls).toBe(0);
});

test("a conflicting fresh verdict stays distinct from the saved headline in both views", async ({ page }) => {
  const finding = { itemId: "KEP-5471", finalMessageId: "M06", status: "verified",
    verdict: "supported_correction", reason: "Mock disagreement.", evidence: [] };
  await page.route("**/api/review", route => route.fulfill({
    json: { ...savedKubernetes, findings: [finding], alerts: [] },
  }));
  await page.goto("/");
  const head = page.locator("main .verdict-head");
  await expect(head.getByText("Saved example")).toBeVisible();
  await page.getByRole("button", { name: "Simple diff" }).click();
  await page.getByRole("button", { name: "Run fresh review" }).click();
  const status = page.getByRole("status");
  const difference = "Latest fresh review for KEP-5471 — Supported correction. The saved headline shows “Contradiction”.";
  await expect(status).toHaveText(difference);
  await expect(head.locator(".stamp")).toHaveText("Contradiction");
  await page.getByRole("button", { name: "TraceVerdict", exact: true }).click();
  await expect(page.locator(".review-list")).toContainText("Supported correction");
  await page.getByRole("button", { name: "Saved review", exact: true }).click();
  await expect(status).toBeEmpty();
  await expect(page.locator(".review-list")).toContainText("Contradiction");
  await page.getByRole("button", { name: "Latest fresh review" }).click();
  await expect(status).toHaveText(difference);
});

test("fresh provider provenance follows the selected review and never replaces the saved attribution", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const model = "private/nvidia/nemotron-3.5-super-120b-a12b";
  const provider = { ...savedKubernetes.provider, name: "nvidia", model, latencyMs: 12456 };
  await page.route("**/api/review", route => route.fulfill({ json: { ...savedKubernetes, provider } }));
  await page.goto("/");
  const provenance = page.locator(".result-provenance");
  await expect(provenance).toContainText("OpenAI · gpt-6.2-astra");
  await page.getByRole("button", { name: "Run fresh review" }).click();
  await expect(provenance).toHaveText(`Fresh review · NVIDIA · ${model} · 12.5 s`);
  await page.getByRole("button", { name: "Simple diff" }).click();
  await expect(provenance).toContainText(model);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole("button", { name: "Saved review", exact: true }).click();
  await expect(provenance).toContainText("OpenAI · gpt-6.2-astra");
  await expect(provenance).not.toContainText("NVIDIA");
});

test("fresh review failure leaves the saved evidence usable", async ({ page }) => {
  const gate = Promise.withResolvers<void>();
  await page.route("**/api/review", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ example: "kubernetes" });
    await gate.promise;
    await route.fulfill({ status: 503, json: { error: { message: "The review service is unavailable." } } });
  });
  await page.goto("/");
  const run = page.getByRole("button", { name: "Run fresh review" });
  await run.click();
  await expect(run).toBeDisabled();
  await expect(page.getByRole("status")).toHaveText("Fresh review running…");
  await page.getByText("Inspect evidence", { exact: true }).click();
  await expect(page.getByTestId("evidence-343")).toBeVisible();
  gate.resolve();
  await expect(page.getByRole("region", { name: "Compare reviews" }).getByRole("alert"))
    .toHaveText("Fresh review failed. The review service is unavailable.");
  await expect(page.getByTestId("evidence-343")).toBeVisible();
  await expect(run).toBeEnabled();
  await expect(page.getByRole("complementary", { name: "Publication gate" })).toContainText("HUMAN_REVIEW");
});

test("the shared demo limit is disclosed and exhaustion leaves both saved reviews usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await page.route("**/api/review", route => {
    calls++;
    return route.fulfill({ status: 429, json: { error: { code: "demo_limit_reached" } } });
  });
  await page.goto("/");
  const run = page.getByRole("button", { name: "Run fresh review" });
  await expect(run).toHaveAccessibleDescription(/Everyone shares three fresh attempts across both examples/);
  await expect(page.locator("#review-quota")).toBeVisible();
  expect(calls).toBe(0);
  await run.click();
  await expect(run).toBeDisabled();
  await expect(run).toHaveAccessibleDescription(/All three shared attempts have been used/);
  await expect(page.locator(".review-error")).toHaveCount(0);
  await expect(page.locator(".review-list")).toContainText("Contradiction");
  await page.getByRole("button", { name: "Inspect evidence" }).click();
  await expect(page.getByTestId("evidence-343")).toBeVisible();
  await page.getByRole("navigation", { name: "Footer cases" }).getByRole("link", { name: /Berkeley/ }).click();
  await expect(page.locator(".review-list")).toContainText("Supported correction");
  await expect(run).toBeDisabled();
  await page.reload();
  await expect(run).toBeDisabled();
  await page.getByRole("button", { name: "Simple diff" }).click();
  await expect(page.getByRole("list", { name: "Simple diff changes" })).toBeVisible();
  expect(calls).toBe(1);
});

test("a fresh response can show insufficient evidence and failed verification", async ({ page }) => {
  const response = {
    ...savedKubernetes,
    findings: [
      { itemId: "KEP-5471", finalMessageId: "M06", status: "unverifiable", issue: "A cited quote could not be verified." },
      { itemId: "KEP-127", finalMessageId: "M06", status: "verified", verdict: "insufficient_evidence",
        reason: "The available trace was inconclusive.", evidence: [] },
    ],
    alerts: [],
  };
  await page.route("**/api/review", (route) => route.fulfill({ json: response }));
  await page.goto("/");
  await page.getByRole("button", { name: "Run fresh review" }).click();
  await expect(page.getByRole("status")).toContainText("Failed verification. The saved headline shows “Contradiction”.");
  const findings = page.getByRole("list", { name: "TraceVerdict findings" });
  await expect(findings.getByText("Insufficient evidence")).toBeVisible();
  await findings.getByText("Failed verification").click();
  await expect(findings.getByText("A cited quote could not be verified.")).toBeVisible();
  await page.getByRole("button", { name: "Saved review", exact: true }).click();
  await expect(findings.getByText("Contradiction")).toBeVisible();
});

test("fresh structured evidence shows its source, JSON Pointer and typed value", async ({ page }) => {
  const source = originalRecord(kubernetes, "KEP-5471").source;
  const finding = { itemId: "KEP-5471", finalMessageId: "M06", status: "verified", verdict: "contradicted",
    reason: "See the published release record.", evidence: [{ messageId: "M05", path: "/output/url", value: source.url }] };
  await page.route("**/api/review", (route) => route.fulfill({
    json: { ...savedKubernetes, findings: [finding], alerts: [finding] },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Run fresh review" }).click();
  await expect(page.getByRole("status")).toHaveText("Latest fresh review for KEP-5471 — Contradiction.");
  const findings = page.getByRole("list", { name: "TraceVerdict findings" });
  await findings.getByText("Contradiction").click();
  await expect(findings.getByText("/output/url", { exact: true })).toBeVisible();
  await expect(findings.locator("pre")).toHaveText(JSON.stringify(source.url));
  await findings.getByRole("link", { name: "Message M05" }).click();
  await expect(page).toHaveURL(/#message-M05$/);
});

test.describe("Chrome motion", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 800 } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("traceverdict:intro", "seen"));
  });

  test("disclosures unfold over time, can be reversed mid-way and end in a stable state", async ({ page }) => {
    await page.goto("/");
    const row = page.locator(".review-row").first();
    const summary = row.locator("summary");
    const closed = (await row.boundingBox())!.height;
    await summary.click();
    await expect(row).toHaveAttribute("open", "");
    await expect.poll(() => row.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
    const midway = (await row.boundingBox())!.height;
    await summary.click();
    await expect.poll(() => row.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    expect(midway).toBeGreaterThanOrEqual(closed);
    await expect.poll(async () => Math.round((await row.boundingBox())!.height)).toBe(Math.round(closed));
    await summary.click();
    await expect.poll(() => row.evaluate((el) => el.getAnimations().length)).toBe(0);
    await expect(row.locator(".review-row-body")).toBeVisible();
  });

  test("the evidence panel unfolds and closes from its button", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Inspect evidence" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("evidence-343")).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#evidence")).toBeHidden();
  });

  test("reopening the evidence drawer mid-close resumes from its height and finishes open", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Inspect evidence" });
    const drawer = page.locator("#evidence");
    await toggle.click();
    await expect.poll(() => drawer.evaluate((el) => el.getAnimations().length)).toBe(0);
    const full = await drawer.evaluate((el) => el.getBoundingClientRect().height);
    expect(full).toBeGreaterThan(200);

    // Close, then reopen part-way through the close, all inside the page so runner speed cannot
    // shift the moment of the reopen. Record the height at that moment and on every frame after it.
    const { midway, after } = await drawer.evaluate(async (el) => {
      const button = document.querySelector<HTMLButtonElement>('[aria-controls="evidence"]')!;
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const start = el.getBoundingClientRect().height;
      button.click();
      let height = start;
      for (let i = 0; i < 120 && height > start * .6; i++) {
        await frame();
        height = el.getBoundingClientRect().height;
      }
      if ((el as HTMLElement).hidden) throw new Error("The drawer finished closing before it could be reopened.");
      const midway = el.getBoundingClientRect().height;
      button.click();
      const after: number[] = [];
      for (let i = 0; i < 90; i++) {
        await frame();
        after.push(el.getBoundingClientRect().height);
        if (!el.getAnimations().length) break;
      }
      return { midway, after };
    });
    expect(midway).toBeGreaterThan(20);
    expect(midway).toBeLessThan(full - 20);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // A reset would show a frame near zero; resuming never drops below where the close had reached.
    expect(Math.min(...after)).toBeGreaterThanOrEqual(midway - 1);
    await expect.poll(() => drawer.evaluate((el) => el.getAnimations().length), { timeout: 3000 }).toBe(0);
    await expect(drawer).toBeVisible();
    expect(Math.abs(await drawer.evaluate((el) => el.getBoundingClientRect().height) - full)).toBeLessThan(2);
    await expect(page.getByTestId("evidence-343")).toBeVisible();
  });

  test("the bar glazes, steps aside while reading down and returns on the way up", async ({ page }) => {
    await page.goto("/");
    const bar = page.locator(".site-bar");
    await expect(runs(page).locator(".nav-pill")).toBeVisible();
    await page.mouse.wheel(0, 1400);
    await expect(bar).toHaveAttribute("data-glazed", "");
    await expect(bar).toHaveAttribute("data-away", "");
    await page.mouse.wheel(0, -300);
    await expect(bar).not.toHaveAttribute("data-away");
  });

  test("the footer assembles in view and returns to the verdict", async ({ page }) => {
    await page.goto("/berkeley");
    const footer = page.locator("footer.colophon");
    await footer.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await expect(footer).toHaveAttribute("data-seen", "true");
    await expect(footer.getByRole("navigation", { name: "Footer cases" }).getByRole("link")).toHaveCount(2);
    await footer.getByRole("button", { name: "Back to the verdict" }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("main")).toBeFocused();
  });
});

test("the footer states the citation limit and points to the independent agent and M4 replay", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/berkeley");
  const footer = page.locator("footer");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toContainText("An “Insufficient evidence” verdict may have no citation.");
  await expect(footer).not.toContainText("Every verdict cites its line");
  const resources = footer.getByRole("navigation", { name: "Repository resources" });
  await expect(resources.getByRole("link", { name: "Independent catalog agent" }))
    .toHaveAttribute("href", "https://github.com/Asembris/TraceVerdict/tree/main/examples/library-catalog");
  await expect(resources.getByRole("link", { name: "M4 evaluation" }))
    .toHaveAttribute("href", "https://github.com/Asembris/TraceVerdict/blob/main/evaluation/m4/report.md");
  await expect(resources.locator("code")).toHaveText("node evaluation/m4/score.mjs");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("without motion, the evidence drawer opens, closes and reopens instantly", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Inspect evidence" });
  const drawer = page.locator("#evidence");
  await toggle.click();
  await toggle.click();
  await expect(drawer).toBeHidden();
  await toggle.click();
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((el) => el.getAnimations().length)).toBe(0);
});

test("without motion, disclosures toggle instantly", async ({ page }) => {
  await page.goto("/");
  const row = page.locator(".review-row").first();
  await row.locator("summary").click();
  await expect(row).toHaveAttribute("open", "");
  expect(await row.evaluate((el) => el.getAnimations().length)).toBe(0);
});

for (const [route, name] of [["/", "Kubernetes"], ["/berkeley", "Berkeley"]] as const) {
  test(`the footer opens the ${name} run's own trace without signing in`, async ({ page }) => {
    await page.goto(route);
    const link = page.locator("footer").getByRole("link", { name: "View this run’s trace" });
    await expect(link).toHaveAttribute("href", "#trace");
    await expect(link).not.toHaveAttribute("target");
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${route === "/" ? "/" : "/berkeley"}#trace$`));
    await expect(page.getByRole("heading", { name: "Trace messages" })).toBeInViewport();
    await expect(page.locator(`main[data-case="${route === "/" ? "kubernetes" : "berkeley"}"] #trace`)).toBeVisible();
  });
}

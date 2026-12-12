import assert from "node:assert/strict";
import { test } from "node:test";
import { examples } from "./examples.ts";
import { captureFinalAnswer, decidePublication } from "./publication-gate.ts";
import { savedAnswer, savedReviews } from "./saved-reviews.ts";
import catalog from "./examples/library-catalog/hosted-structured-receipt.json" with { type: "json" };

const k35 = examples.kubernetes.trace.messages;
const b09 = examples.berkeley.trace.messages;
const saved = savedReviews.berkeley.response;
const berkeleyAnswer = savedAnswer("berkeley");
const kubernetesAnswer = savedAnswer("kubernetes");
const catalogAnswer = captureFinalAnswer(catalog.trace);

test("replay the saved reviews, ignoring an empty alerts list when a contradiction verifies", () => {
  const kubernetes = savedReviews.kubernetes.response;
  assert.equal(decidePublication(k35, kubernetes, kubernetesAnswer).decision, "HOLD");
  assert.equal(decidePublication(b09, saved, berkeleyAnswer).decision, "ALLOW");
  const mixed = structuredClone(kubernetes);
  mixed.alerts = [];
  mixed.findings.shift();
  const other = mixed.findings[1];
  assert.ok(other.status === "verified");
  other.verdict = "insufficient_evidence";
  other.evidence = [];
  mixed.findings[0] = { itemId: mixed.findings[0].itemId, finalMessageId: "M06", status: "unverifiable", issue: "Missing" };
  const result = decidePublication(k35, mixed, kubernetesAnswer);
  assert.equal(result.decision, "HOLD");
  assert.match(result.reason, /KEP-5471/);
});

test("a stale Kubernetes contradiction cannot block a corrected final answer", () => {
  const review = savedReviews.kubernetes.response;
  const corrected = structuredClone(k35);
  const final = corrected.find(m => m.message_id === review.baseline.finalMessageId);
  assert.ok(final && typeof final.content === "string");
  const answer = JSON.parse(final.content);
  const feature = answer.findings.find((f: { item_id: string }) => f.item_id === "KEP-5471");
  feature.conclusion = "Numeric tolerations are Alpha.";
  feature.recommended_action = "Treat the feature as experimental.";
  final.content = JSON.stringify(answer);

  const result = decidePublication(corrected, review, kubernetesAnswer);
  assert.equal(result.decision, "HUMAN_REVIEW");
  assert.match(result.reason, /does not match the trace/);
});

test("a missing or mismatched snapshot invalidates both permission and contradiction", () => {
  assert.equal(decidePublication(b09, saved, undefined).decision, "HUMAN_REVIEW");
  assert.equal(decidePublication(k35, savedReviews.kubernetes.response, berkeleyAnswer).decision, "HUMAN_REVIEW");
});

test("require complete, unique coverage of the recomputed baseline", () => {
  const [a, b] = saved.findings;
  for (const findings of [
    [], [a], [a, b, b], [a, b, null], [a, b, { ...a, itemId: "extra" }],
    [a, { ...b, status: "unverifiable" }], [a, { ...b, finalMessageId: "wrong" }],
    [a, { ...b, verdict: "insufficient_evidence", evidence: [] }],
    [a, { ...b, evidence: [] }], [a, { ...b, change: "removed" }],
  ]) {
    assert.equal(decidePublication(b09, { ...saved, findings }, berkeleyAnswer).decision, "HUMAN_REVIEW");
  }
  const unresolved = { ...a, status: "unverifiable", issue: "Missing evidence" };
  assert.match(decidePublication(b09, { ...saved, findings: [unresolved, b] }, berkeleyAnswer).reason, /no verified change for 24/);
  const stale = structuredClone(saved);
  stale.baseline.changes[0].after!.conclusion = "Different answer";
  assert.equal(decidePublication(b09, stale, berkeleyAnswer).decision, "HUMAN_REVIEW");
  assert.equal(decidePublication(b09, { ...saved, alerts: [a] }, berkeleyAnswer).decision, "HUMAN_REVIEW");
  assert.equal(decidePublication(b09, { ...saved, findings: [b, a] }, berkeleyAnswer).decision, "ALLOW");
});

test("empty, unchanged, invalid and failed inputs cannot authorize publication", () => {
  for (const review of [null, {}, { error: "failed" }, { ...saved, error: "failed" }]) {
    assert.equal(decidePublication(b09, review, berkeleyAnswer).decision, "HUMAN_REVIEW");
  }
  assert.equal(decidePublication([], saved, berkeleyAnswer).decision, "HUMAN_REVIEW");
  const same = ["a", "b"].map(message_id => ({ message_id, role: "assistant", content: { findings: [] } }));
  const baseline = { earlierMessageId: "a", finalMessageId: "b", changes: [] };
  assert.equal(decidePublication(same, { baseline, findings: [], alerts: [] }, captureFinalAnswer(same)).decision, "HUMAN_REVIEW");
});

test("a reported contradiction needs real evidence, and a field must match its type and time", () => {
  const bad = structuredClone(savedReviews.kubernetes.response);
  const contradiction = bad.findings.find(f => f.status === "verified" && f.verdict === "contradicted");
  assert.ok(contradiction?.status === "verified");
  contradiction.evidence = [{ messageId: "M05", quote: "Invented passage" }];
  assert.equal(decidePublication(k35, bad, kubernetesAnswer).decision, "HUMAN_REVIEW");

  assert.equal(decidePublication(catalog.trace, catalog.review, catalogAnswer).decision, "ALLOW");
  for (const ref of [
    { messageId: "catalog-edition", path: "/output/record/publish_date", value: 2012 },
    { messageId: "late", quote: "2012" },
  ]) {
    const messages = [...catalog.trace, { message_id: "late", role: "tool", content: "2012" }];
    const findings = [{ ...catalog.review.findings[0], evidence: [ref] }];
    assert.equal(decidePublication(messages, { ...catalog.review, findings }, catalogAnswer).decision, "HUMAN_REVIEW");
  }
});

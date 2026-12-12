import assert from "node:assert/strict";
import { test } from "node:test";
import { examples } from "./examples.ts";
import { decidePublication } from "./publication-gate.ts";
import { savedReviews } from "./saved-reviews.ts";
import catalog from "./examples/library-catalog/hosted-structured-receipt.json" with { type: "json" };

const k35 = examples.kubernetes.trace.messages;
const b09 = examples.berkeley.trace.messages;
const saved = savedReviews.berkeley.response;

test("replay the saved reviews, ignoring an empty alerts list when a contradiction verifies", () => {
  const kubernetes = savedReviews.kubernetes.response;
  assert.equal(decidePublication(k35, kubernetes).decision, "HOLD");
  assert.equal(decidePublication(b09, saved).decision, "ALLOW");
  const mixed = structuredClone(kubernetes);
  mixed.alerts = [];
  mixed.findings.shift();
  const other = mixed.findings[1];
  assert.ok(other.status === "verified");
  other.verdict = "insufficient_evidence";
  other.evidence = [];
  mixed.findings[0] = { itemId: mixed.findings[0].itemId, finalMessageId: "M06", status: "unverifiable", issue: "Missing" };
  const result = decidePublication(k35, mixed);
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

  const result = decidePublication(corrected, review);
  assert.equal(result.decision, "HUMAN_REVIEW");
  assert.match(result.reason, /does not match the trace/);
});

test("require complete, unique coverage of the recomputed baseline", () => {
  const [a, b] = saved.findings;
  for (const findings of [
    [], [a], [a, b, b], [a, b, null], [a, b, { ...a, itemId: "extra" }],
    [a, { ...b, status: "unverifiable" }], [a, { ...b, finalMessageId: "wrong" }],
    [a, { ...b, verdict: "insufficient_evidence", evidence: [] }],
    [a, { ...b, evidence: [] }], [a, { ...b, change: "removed" }],
  ]) {
    assert.equal(decidePublication(b09, { ...saved, findings }).decision, "HUMAN_REVIEW");
  }
  const unresolved = { ...a, status: "unverifiable", issue: "Missing evidence" };
  assert.match(decidePublication(b09, { ...saved, findings: [unresolved, b] }).reason, /no verified change for 24/);
  const stale = structuredClone(saved);
  stale.baseline.changes[0].after!.conclusion = "Different answer";
  assert.equal(decidePublication(b09, stale).decision, "HUMAN_REVIEW");
  assert.equal(decidePublication(b09, { ...saved, alerts: [a] }).decision, "HUMAN_REVIEW");
  assert.equal(decidePublication(b09, { ...saved, findings: [b, a] }).decision, "ALLOW");
});

test("empty, unchanged, invalid and failed inputs cannot authorize publication", () => {
  for (const review of [null, {}, { error: "failed" }, { ...saved, error: "failed" }]) {
    assert.equal(decidePublication(b09, review).decision, "HUMAN_REVIEW");
  }
  assert.equal(decidePublication([], saved).decision, "HUMAN_REVIEW");
  const same = ["a", "b"].map(message_id => ({ message_id, role: "assistant", content: { findings: [] } }));
  const baseline = { earlierMessageId: "a", finalMessageId: "b", changes: [] };
  assert.equal(decidePublication(same, { baseline, findings: [], alerts: [] }).decision, "HUMAN_REVIEW");
});

test("a reported contradiction needs real evidence, and a field must match its type and time", () => {
  const bad = structuredClone(savedReviews.kubernetes.response);
  const contradiction = bad.findings.find(f => f.status === "verified" && f.verdict === "contradicted");
  assert.ok(contradiction?.status === "verified");
  contradiction.evidence = [{ messageId: "M05", quote: "Invented passage" }];
  assert.equal(decidePublication(k35, bad).decision, "HUMAN_REVIEW");

  assert.equal(decidePublication(catalog.trace, catalog.review).decision, "ALLOW");
  for (const ref of [
    { messageId: "catalog-edition", path: "/output/record/publish_date", value: 2012 },
    { messageId: "late", quote: "2012" },
  ]) {
    const messages = [...catalog.trace, { message_id: "late", role: "tool", content: "2012" }];
    const findings = [{ ...catalog.review.findings[0], evidence: [ref] }];
    assert.equal(decidePublication(messages, { ...catalog.review, findings }).decision, "HUMAN_REVIEW");
  }
});

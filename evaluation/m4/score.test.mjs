import { strict as assert } from "node:assert";
import { test } from "node:test";
import { scoreItems } from "./score.mjs";

test("score all labeled items including mistakes absent from the baseline", () => {
  const items = [
    { itemId: "uncaught", label: "mistake" },
    { itemId: "caught", label: "mistake" },
    { itemId: "cleared", label: "justified" },
    { itemId: "uncleared", label: "justified" },
    { itemId: "same", label: "unchanged" },
    { itemId: "uncertain", label: "indeterminate" },
  ];
  const result = scoreItems(items, {
    baseline: { changes: items.slice(1).map(({ itemId }) => ({ itemId })) },
    alerts: [{ itemId: "caught" }, { itemId: "uncertain" }],
    findings: [
      { itemId: "caught", status: "verified", verdict: "contradicted" },
      { itemId: "cleared", status: "verified", verdict: "supported_correction" },
      { itemId: "uncleared", status: "unverifiable" },
      { itemId: "same", status: "verified", verdict: "insufficient_evidence" },
      { itemId: "uncertain", status: "verified", verdict: "contradicted" },
    ],
  });
  assert.equal(result.mistakes, 2);
  assert.equal(result.baselineMissed, 1);
  assert.equal(result.reviewMissed, 1);
  assert.equal(result.baselineFalse, 3);
  assert.equal(result.reviewFalse, 0);
  assert.equal(result.reviewIndeterminate, 1);
  assert.equal(result.corrections, 2);
  assert.equal(result.cleared, 1);
  assert.equal(result.insufficient, 1);
  assert.equal(result.unverifiable, 1);
});

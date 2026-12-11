import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { examples } from "./examples.ts";
import { verifyReview } from "./review-findings.ts";
import { readReviewTrace } from "./review-trace.ts";
import { savedReviews } from "./saved-reviews.ts";

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

test("saved review responses match their captured inputs and verify against the trace", () => {
  for (const id of ["kubernetes", "berkeley"] as const) {
    const messages = examples[id].trace.messages;
    const { response, inputHash, responseHash } = savedReviews[id];
    assert.equal(hash(messages), inputHash);
    assert.equal(hash(response), responseHash);

    const trace = readReviewTrace(messages);
    assert.deepEqual(response.baseline, trace.baseline);
    const replay = response.findings.map((finding) => {
      const change = trace.baseline.changes.find(({ itemId }) => itemId === finding.itemId);
      assert.ok(change);
      return { ...finding, change: !change.before ? "added" : !change.after ? "removed" : "revised" };
    });
    assert.deepEqual(verifyReview(trace, { findings: replay }), {
      findings: response.findings, alerts: response.alerts,
    });
  }
});

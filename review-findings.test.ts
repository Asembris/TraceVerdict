import { strict as assert } from "node:assert";
import { test } from "node:test";
import { verifyReview } from "./review-findings.ts";
import { readReviewTrace } from "./review-trace.ts";

const draftFinding = { item_id: "A", conclusion: 'The first record says "unconfirmed".' };
const followup = 'The record specifies "Alpha".\nTesting is optional.';

function reviewTrace(finalFindings = [{ item_id: "A", conclusion: "Stable." }]) {
  return readReviewTrace([
    { message_id: "draft", role: "assistant", content: JSON.stringify({ findings: [draftFinding] }) },
    { message_id: "tool", role: "tool", content: { output: JSON.stringify({ text: followup }) } },
    { message_id: "final", role: "assistant", content: { findings: finalFindings } },
    { message_id: "after", role: "tool", content: "Late evidence." },
  ]);
}

const revision = {
  itemId: "A",
  change: "revised",
  finalMessageId: "final",
  verdict: "contradicted",
  reason: "The logged source gives a different stage.",
  evidence: [{ messageId: "tool", quote: followup }],
};

test("a genuine removal cites the earlier finding and identifies the examined final answer", () => {
  const { findings, alerts } = verifyReview(reviewTrace([]), { findings: [{
    ...revision,
    change: "removed",
    verdict: "insufficient_evidence",
    reason: "The follow-up does not establish whether the earlier finding should remain.",
    evidence: [{ messageId: "draft", quote: draftFinding.conclusion }],
  }] });
  assert.equal(findings[0].status, "verified");
  assert.equal(findings[0].finalMessageId, "final");
  assert.deepEqual(alerts, []);
});

test("a surviving item cannot be reported as removed", () => {
  const { findings, alerts } = verifyReview(reviewTrace(), { findings: [{ ...revision, change: "removed" }] });
  assert.deepEqual(findings[0], {
    itemId: "A", finalMessageId: "final", status: "unverifiable",
    issue: "The finding still exists in the final answer.",
  });
  assert.deepEqual(alerts, []);
});

test("exact decoded tool quotes verify and contradicted findings enter alerts", () => {
  const { findings, alerts } = verifyReview(reviewTrace(), { findings: [revision] });
  assert.equal(findings[0].status, "verified");
  assert.deepEqual(alerts, findings);
});

test("missing messages, invented quotes and late evidence cannot enter alerts", () => {
  for (const [messageId, quote, issue] of [
    ["missing", followup, /does not exist/],
    ["tool", "The record specifies Beta.", /does not occur/],
    ["after", "Late evidence.", /unavailable before the final answer/],
  ] as const) {
    const { findings, alerts } = verifyReview(reviewTrace(), { findings: [{
      ...revision, evidence: [{ messageId, quote }],
    }] });
    const [finding] = findings;
    assert.equal(finding.status, "unverifiable");
    if (finding.status === "unverifiable") assert.match(finding.issue, issue);
    assert.deepEqual(alerts, []);
  }
});

test("missing reviews and removals without earlier quotes are unverifiable", () => {
  const omission = { ...revision, change: "removed", verdict: "insufficient_evidence" };
  const missing = verifyReview(reviewTrace(), { findings: [] });
  const missingQuote = verifyReview(reviewTrace([]), { findings: [omission] });
  assert.equal(missing.findings[0].status, "unverifiable");
  assert.equal(missingQuote.findings[0].status, "unverifiable");
});

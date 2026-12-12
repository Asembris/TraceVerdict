import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { matchesEvidence, readEvidence } from "./review-evidence.ts";
import { verifyReview } from "./review-findings.ts";
import { decodeContent, readReviewTrace } from "./review-trace.ts";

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

test("a removal cites the earlier finding and identifies the examined final answer", () => {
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

test("a structured citation to an earlier conclusion cannot replace a removal quote", () => {
  const { findings } = verifyReview(reviewTrace([]), { findings: [{
    ...revision,
    change: "removed",
    verdict: "insufficient_evidence",
    evidence: [{ messageId: "draft", path: "/findings/0/conclusion", value: draftFinding.conclusion }],
  }] });
  assert.equal(findings[0].status, "unverifiable");
  if (findings[0].status === "unverifiable") assert.match(findings[0].issue, /needs a quote from the earlier finding/);
});

const catalog: { isbn: string; trace: ReturnType<typeof readReviewTrace>["messages"] } = JSON.parse(
  readFileSync(new URL("./examples/library-catalog/receipt.json", import.meta.url), "utf8"),
);
const editionId = "catalog-edition";
const year = { messageId: editionId, path: "/output/record/publish_date", value: "2012" };
const language = { messageId: editionId, path: "/output/record/languages/0/key", value: "/languages/eng" };

function verifyCatalog(evidence: unknown[], messages = catalog.trace) {
  const trace = readReviewTrace(messages);
  return verifyReview(trace, { findings: [{
    itemId: catalog.isbn,
    change: "revised",
    finalMessageId: trace.baseline.finalMessageId,
    verdict: "supported_correction",
    reason: "The ISBN lookup supplies the edition's publication year and language.",
    evidence,
  }] });
}

test("the real catalog review accepts exact decoded year and nested language fields", () => {
  const { findings, alerts } = verifyCatalog([year, language, { messageId: editionId, quote: "Houghton Mifflin Harcourt" }]);
  const [finding] = findings;
  assert.equal(finding.status, "verified");
  if (finding.status === "verified") assert.deepEqual(finding.evidence.slice(0, 2), [year, language]);
  assert.deepEqual(alerts, []);
});

test("the real catalog review rejects wrong values, types, fields and post-final fields", () => {
  for (const invalid of [
    { ...year, value: "1968" },
    { ...year, value: 2012 },
    { ...year, path: "/output/record/missing", value: null },
    { ...year, path: "/output/record/title" },
    { ...language, path: "/output/record/languages/00/key" },
    { ...language, path: "/output/record/languages/1/key" },
  ]) {
    const { findings, alerts } = verifyCatalog([invalid]);
    const [finding] = findings;
    assert.equal(finding.status, "unverifiable", JSON.stringify(invalid));
    if (finding.status === "unverifiable") assert.match(finding.issue, /Field path or value does not match/);
    assert.deepEqual(alerts, []);
  }
  const edition = catalog.trace.find(({ message_id }) => message_id === editionId)!;
  const { findings, alerts } = verifyCatalog([{ ...year, messageId: "late-edition" }], [
    ...catalog.trace, { ...edition, message_id: "late-edition" },
  ]);
  assert.equal(findings[0].status, "unverifiable");
  if (findings[0].status === "unverifiable") assert.match(findings[0].issue, /unavailable before the final answer/);
  assert.deepEqual(alerts, []);
});

test("rounded integers cannot be accepted as reviewer evidence or verified alerts", () => {
  const value = JSON.parse("9007199254740993");
  const ref = { messageId: "tool", path: "/id", value };
  assert.equal(value, JSON.parse("9007199254740992"));
  assert.equal(readEvidence(ref), undefined);
  assert.equal(matchesEvidence({ id: value }, ref), false);

  const { findings, alerts } = verifyReview(reviewTrace(), { findings: [{
    ...revision, evidence: [...revision.evidence, ref],
  }] });
  assert.equal(findings[0].status, "unverifiable");
  assert.deepEqual(alerts, []);
});

test("large IDs as strings, safe integer boundaries and fractional values verify exactly", () => {
  for (const id of ["9007199254740993", Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 1.5]) {
    const source = decodeContent({ output: JSON.stringify({ id }) });
    const ref = readEvidence({ messageId: "tool", path: "/output/id", value: id });
    assert.ok(ref && matchesEvidence(source, ref));
  }
});

test("JSON Pointer escapes keys and only resolves own properties and exact scalars", () => {
  const content = { "a/b": { "~1": [null, true, 27, ""] }, "": "empty key" };
  const cites = (path: string, value: unknown, source: unknown = content) => {
    const evidence = readEvidence({ messageId: editionId, path, value });
    return evidence ? matchesEvidence(source, evidence) : false;
  };
  assert.ok(cites("/a~1b/~01/0", null));
  assert.ok(cites("/a~1b/~01/1", true));
  assert.ok(cites("/a~1b/~01/2", 27));
  assert.ok(cites("/a~1b/~01/3", ""));
  assert.ok(cites("/", "empty key"));
  assert.ok(cites("", "root scalar", "root scalar"));
  assert.equal(cites("/a~1b/~01/2", "27"), false);
  assert.equal(cites("/a~2b", null), false);
  assert.equal(cites("#/a~1b", null), false);
  assert.equal(cites("/a~1b/~01/length", 4), false);
  assert.equal(cites("/a~1b/~01/-", null), false);
  assert.equal(cites("/a~1b/~01", [null, true, 27, ""]), false);
  assert.equal(cites("/inherited", 27, Object.create({ inherited: 27 })), false);
  assert.equal(readEvidence({ ...year, quote: "2012" }), undefined);
});

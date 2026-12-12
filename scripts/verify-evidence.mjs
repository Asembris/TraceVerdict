import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { verifyCitations } from "../examples/library-catalog/review.mjs";
import { readReviewTrace } from "../review-trace.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));
const hash = (text) => createHash("sha256").update(text).digest("hex");
const catalog = (name) => json("examples/library-catalog/" + name + ".json");
const m4 = (name) => json("evaluation/m4/" + name + ".json");

function replay(trace, review) {
  const { baseline } = readReviewTrace(trace);
  assert.deepEqual(review.baseline, baseline);
  assert.deepEqual(review.findings.map(f => f.itemId), baseline.changes.map(c => c.itemId));
  return verifyCitations(trace, review);
}

test("Catalog · original deployed review retains its failed verification and no alerts", () => {
  const { trace, review, target, verifiedQuotes } = catalog("receipt");
  assert.equal(target, "deployed");
  assert.equal(verifiedQuotes, 0);
  assert.equal(review.findings.length, 1);
  assert.equal(review.findings[0].status, "unverifiable");
  assert.equal(review.findings[0].issue, "Quote does not occur in message catalog-edition.");
  assert.deepEqual(replay(trace, review), { verifiedQuotes: 0, verifiedFields: 0 });
});

for (const [name, target] of [["structured-receipt", "local"], ["hosted-structured-receipt", "deployed"]]) {
  test("Catalog · " + target + " replay verifies five distinct fields on the original trace", () => {
    const receipt = catalog(name);
    const { trace, review } = receipt;
    assert.equal(receipt.target, target);
    if (target === "deployed") assert.equal(receipt.environment, "production");
    assert.deepEqual(trace, catalog("receipt").trace);
    assert.equal(receipt.traceSha256, hash(JSON.stringify(trace)));
    assert.deepEqual(receipt.agentCalls, []);
    assert.equal(review.findings.length, 1);
    const [finding] = review.findings;
    assert.equal(finding.verdict, "supported_correction");
    assert.equal(finding.status, "verified");
    const counts = replay(trace, review);
    assert.deepEqual(counts, { verifiedQuotes: receipt.verifiedQuotes, verifiedFields: receipt.verifiedFields });
    assert.deepEqual(counts, { verifiedQuotes: 0, verifiedFields: 5 });
    assert.ok(finding.evidence.every(ref => ref.messageId === "catalog-edition"));
    assert.equal(new Set(finding.evidence.map(ref => ref.path)).size, 5);
  });
}

const highlights = {
  B1014: ["2", "mistake", "contradicted"],
  K34: ["KEP-4381", "justified", "supported_correction"],
  B1028: ["33", "justified", "contradicted"],
  K33: ["KEP-4974", "unchanged", "supported_correction"],
};
const cohort = Object.keys(highlights);
const labels = m4("labels").runs;
for (const id of cohort) {
  test("M4 · " + id + " sources, citations, alerts and highlighted verdict agree", () => {
    const trace = m4("runs/" + id + "/trace");
    const review = m4("runs/" + id + "/review");
    const content = (key) => trace.find(message => message.message_id === key).content;
    const before = JSON.parse(content("M01").split("\n\n", 2)[1]);
    const after = JSON.parse(content("M05").output);
    for (const [side, record] of [["before", before], ["after", after]]) {
      const source = m4("sources/" + id + "-" + side);
      assert.equal(hash(source.text), source.snapshot_sha256);
      assert.deepEqual(record, {
        source_id: source.source_id, url: source.url, sha256: source.original_sha256, text: source.text,
      });
    }
    const [itemId, label, verdict] = highlights[id];
    const items = labels.find(run => run.id === id).items;
    assert.equal(items.find(item => item.itemId === itemId)?.label, label);
    assert.equal(review.findings.find(f => f.itemId === itemId)?.verdict, verdict);
    replay(trace, review);
    assert.ok(review.findings.every(f => f.status === "verified"));
  });
}

// Run the published scorer unchanged. Compare all cells, including indeterminate cases,
// with the report a judge sees. A partial cohort must fail even if the scorer exits zero.
test("M4 · reproduce all four score rows, totals, timing and spend from frozen inputs", () => {
  assert.deepEqual(labels.map(run => run.id), cohort);
  const output = execFileSync(process.execPath, ["--import", "./scripts/offline.mjs", "evaluation/m4/score.mjs"], {
    encoding: "utf8",
  });
  assert.match(output, /Reviewed 4\/4 attempted runs\./);
  const report = read("evaluation/m4/report.md");
  const rows = (text) => text.split(/\r?\n/).filter(line => line.startsWith("| "))
    .map(line => line.replaceAll("**", "").replaceAll(",", "").split("|").slice(1, -1).map(s => s.trim()));
  const scored = rows(output);
  const published = rows(report);
  const count = cohort.length + 3; // Header, separator, four runs, total
  assert.equal(scored.length, count + 2 + cohort.length);
  assert.equal(published.length, scored.length);
  assert.deepEqual(scored.slice(0, count), published.slice(0, count));
  const timings = scored.slice(count + 2).map(([id, status, mini, cost, time, review, usd, seconds]) => {
    assert.equal(status, "complete / 200");
    return [id, mini, time, cost, review, seconds, usd];
  });
  assert.deepEqual(timings, published.slice(count + 2));
  const estimate = output.match(/Total accounted estimate: \$(\d+\.\d+)/)?.[1];
  assert.equal(estimate, "0.25917");
  assert.ok(report.includes("**$" + estimate + " total**"));
});

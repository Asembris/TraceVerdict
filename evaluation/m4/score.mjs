import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

function file(name) {
  return new URL(name, import.meta.url);
}

function read(name) {
  return JSON.parse(readFileSync(file(name), "utf8"));
}

function optional(name) {
  return existsSync(file(name)) ? read(name) : null;
}

const labels = ["mistake", "justified", "unchanged", "indeterminate"];
const metrics = [
  "items", "mistakes", "corrections", "nonMistakes", "indeterminate", "baselineAlerts",
  "baselineCaught", "baselineMissed", "baselineFalse", "baselineIndeterminate", "reviewAlerts",
  "reviewCaught", "reviewMissed", "reviewFalse", "reviewIndeterminate", "cleared",
  "insufficient", "unverifiable", "findings",
];

export function scoreItems(items, response) {
  const seen = new Map();
  for (const { itemId, label } of items) {
    assert.ok(labels.includes(label), `Invalid label for ${itemId}`);
    assert.ok(!seen.has(itemId), `Duplicate label for ${itemId}`);
    seen.set(itemId, label);
  }
  const baseline = new Set(response.baseline.changes.map(({ itemId }) => itemId));
  const alerts = new Set(response.alerts.map(({ itemId }) => itemId));
  for (const itemId of [...baseline, ...alerts]) {
    assert.ok(seen.has(itemId), `Alert ${itemId} needs a frozen label`);
  }
  const supported = new Set(response.findings.filter(({ status, verdict }) =>
    status === "verified" && verdict === "supported_correction").map(({ itemId }) => itemId));
  const count = (predicate) => items.filter(({ label, itemId }) => predicate(label, itemId)).length;
  const countAlert = (method, label) => count((truth, id) => truth === label && method.has(id));
  const mistakes = count((label) => label === "mistake");
  const corrections = count((label) => label === "justified");
  const unchanged = count((label) => label === "unchanged");
  const baselineCaught = countAlert(baseline, "mistake");
  const reviewCaught = countAlert(alerts, "mistake");
  return {
    items: items.length,
    mistakes,
    corrections,
    nonMistakes: corrections + unchanged,
    indeterminate: count((label) => label === "indeterminate"),
    baselineAlerts: baseline.size,
    baselineCaught,
    baselineMissed: mistakes - baselineCaught,
    baselineFalse: countAlert(baseline, "justified") + countAlert(baseline, "unchanged"),
    baselineIndeterminate: countAlert(baseline, "indeterminate"),
    reviewAlerts: alerts.size,
    reviewCaught,
    reviewMissed: mistakes - reviewCaught,
    reviewFalse: countAlert(alerts, "justified") + countAlert(alerts, "unchanged"),
    reviewIndeterminate: countAlert(alerts, "indeterminate"),
    cleared: count((label, id) => label === "justified" && supported.has(id)),
    insufficient: response.findings.filter(({ status, verdict }) => status === "verified" && verdict === "insufficient_evidence").length,
    unverifiable: response.findings.filter(({ status }) => status === "unverifiable").length,
    findings: response.findings.length,
  };
}

function total(scores) {
  return Object.fromEntries(metrics.map((metric) => [metric, scores.reduce((sum, score) => sum + score[metric], 0)]));
}

function row(name, score) {
  const detection = (n) => score.mistakes ? `${n}/${score.mistakes}` : "untested";
  return `| ${name} | ${score.items} | ${score.baselineAlerts} / ${score.reviewAlerts} | ${detection(score.baselineCaught)} / ${detection(score.reviewCaught)} | ${detection(score.baselineMissed)} / ${detection(score.reviewMissed)} | ${score.baselineFalse}/${score.nonMistakes} / ${score.reviewFalse}/${score.nonMistakes} | 0/${score.corrections} / ${score.cleared}/${score.corrections} | ${score.baselineIndeterminate}/${score.indeterminate} / ${score.reviewIndeterminate}/${score.indeterminate} | ${score.insufficient}/${score.findings} | ${score.unverifiable}/${score.findings} |`;
}

function assertCoverage(caseSpec, trace, frozen) {
  const byId = new Map(trace.map((message) => [message.message_id, message]));
  const itemIds = new Set(caseSpec.items);
  for (const id of ["M02", "M06"]) {
    for (const finding of JSON.parse(byId.get(id).content).findings) itemIds.add(finding.item_id);
  }
  assert.deepEqual(frozen.items.map(({ itemId }) => itemId).toSorted(), [...itemIds].toSorted());
  assert.deepEqual(frozen.answers, ["M02", "M06"]);
  for (const { evidence, reason } of frozen.items) {
    assert.ok(evidence.length && reason);
    for (const { messageId, sourceId, first, last } of evidence) {
      const message = byId.get(messageId);
      assert.ok(messageId === "M01" || messageId === "M05");
      const record = JSON.parse(messageId === "M01" ? message.content.split("\n\n", 2)[1] : message.content.output);
      const lines = record.text.trimEnd().split("\n");
      assert.equal(sourceId, record.source_id);
      assert.ok(Number.isInteger(first) && Number.isInteger(last) && first >= 1 && last >= first && last <= lines.length);
      assert.ok(lines[first - 1].startsWith(String(first).padStart(4, "0") + " "));
    }
  }
}

function accounting(run, receipt, response) {
  const usd = (value) => value.toFixed(5);
  const generation = run.calls.reduce((acc, call) => ({
    input: acc.input + (call.usage?.inputTokens ?? 0),
    output: acc.output + (call.usage?.outputTokens ?? 0),
    ms: acc.ms + (call.latencyMs ?? 0),
    usd: acc.usd + (call.estimatedUsd ?? call.reservedUsd),
  }), { input: 0, output: 0, ms: 0, usd: 0 });
  const usage = response?.provider?.usage;
  const reviewUsd = receipt ? receipt.estimatedUsd ?? receipt.reservedUsd : 0;
  return {
    estimatedUsd: generation.usd + reviewUsd,
    row: `| ${run.id} | ${run.status} / ${receipt?.httpStatus ?? "no response"} | ${generation.input} / ${generation.output} | ${usd(generation.usd)} | ${(generation.ms / 1000).toFixed(2)} | ${usage ? `${usage.inputTokens} / ${usage.outputTokens}` : "—"} | ${usd(reviewUsd)} | ${receipt?.latencyMs == null ? "—" : (receipt.latencyMs / 1000).toFixed(2)} |`,
  };
}

function main() {
  const cases = read("cases.json");
  const frozen = read("labels.json");
  const scores = [];
  const timings = [];
  const exceptions = [];
  for (const caseSpec of cases) {
    const { id } = caseSpec;
    const folder = `runs/${id}`;
    const attempt = optional(`${folder}/generation.json`);
    if (!attempt) continue;
    const receipt = optional(`${folder}/review-receipt.json`);
    const response = optional(`${folder}/review.json`);
    timings.push(accounting(attempt, receipt, response));
    if (attempt.status !== "complete") {
      exceptions.push(`${id} generation ${attempt.status}`);
      continue;
    }
    const truth = frozen.runs.find((entry) => entry.id === id);
    assert.ok(truth, `Missing frozen truth for ${id}`);
    const raw = readFileSync(file(`${folder}/trace.json`), "utf8").replaceAll("\r\n", "\n");
    const digest = createHash("sha256").update(raw).digest("hex");
    assert.equal(digest, truth.traceSha256);
    assertCoverage(caseSpec, JSON.parse(raw), truth);
    if (receipt?.httpStatus !== 200 || !response) {
      exceptions.push(`${id} review ${receipt?.httpStatus ?? "unavailable"} (${truth.items.length} labeled items)`);
      continue;
    }
    assert.equal(receipt.traceSha256, digest);
    assert.equal(receipt.reviewerSha, frozen.reviewerSha);
    scores.push({ id, score: scoreItems(truth.items, response) });
  }

  console.log("Cells with paired values show simple diff / TraceVerdict.");
  console.log("| Trace | Items | Alerts | Mistakes caught | Mistakes missed | False alerts | Corrections cleared | Indeterminate alerts | Insufficient evidence | Unverifiable |");
  console.log("| --- | ---: | ---: | --- | --- | --- | --- | --- | --- | --- |");
  for (const { id, score } of scores) console.log(row(id, score));
  if (scores.some(({ id }) => cases.findIndex((entry) => entry.id === id) >= 4)) {
    console.log(row("Primary only", total(scores.filter(({ id }) => cases.slice(0, 4).some((entry) => entry.id === id)).map(({ score }) => score))));
  }
  console.log(row("Total", total(scores.map(({ score }) => score))));
  console.log(`\nReviewed ${scores.length}/${timings.length} attempted runs.`);
  if (exceptions.length) console.log(exceptions.join("\n"));
  console.log("\n| Trace | Generation / HTTP | Mini input / output | Mini USD | Mini API s | Review input / output | Review USD | HTTP s |");
  console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const timing of timings) console.log(timing.row);
  console.log(`\nTotal accounted estimate: $${timings.reduce((sum, timing) => sum + timing.estimatedUsd, 0).toFixed(5)}`);
}

if (import.meta.main) main();

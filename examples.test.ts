import assert from "node:assert/strict";
import test from "node:test";
import { examples } from "./examples.ts";

// The desk paraphrases each case in one sentence pair, so every marked word must be verbatim.
for (const [key, example] of Object.entries(examples)) {
  test(`${key} desk marks quote the logged record and the final answer`, () => {
    const { trace, headline, headlineLine, recordLines, claimPhrase, sourcePhrase } = example;
    const lines = trace.evidence.source.lines;
    const keyLine = lines[headlineLine - 1];
    assert.ok(keyLine.includes(headline.record[1]), `${headline.record[1]} is on line ${headlineLine}`);
    assert.ok(keyLine.includes(sourcePhrase), `${sourcePhrase} is on line ${headlineLine}`);
    assert.equal(headline.agent[1], claimPhrase);
    const firstSentence = trace.final.conclusion.match(/^.*?\.(?=\s|$)/)?.[0] ?? "";
    assert.ok(firstSentence.includes(claimPhrase), `${claimPhrase} opens the final answer`);
    assert.ok(recordLines.includes(headlineLine));
    for (const line of recordLines) {
      assert.ok(
        trace.evidence.excerpts.some(({ first, last }) => first <= line && line <= last),
        `line ${line} is inside a logged excerpt`,
      );
    }
  });
}

test("the Kubernetes claim cites lines inside the Alpha section it contradicts", () => {
  const { trace } = examples.kubernetes;
  assert.ok(trace.final.evidenceRefs.includes("K35-S2 lines 405-410"));
  const section = trace.evidence.source.lines.slice(342, 410);
  assert.equal(section[0], "0343 New features in Alpha");
  assert.ok(!section.slice(1).some((line) => /^\d+ New features in/.test(line)));
});

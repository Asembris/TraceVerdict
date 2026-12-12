import { strict as assert } from "node:assert";
import { test } from "node:test";
import samepage from "./traces/samepage-drop.test-data.json" with { type: "json" };
import kubernetes from "./traces/k35.json" with { type: "json" };
import berkeley from "./traces/b09.json" with { type: "json" };
import { readReviewTrace } from "./review-trace.ts";

test("the saved SamePage finding is a removal when the final findings array is empty", () => {
  // The experiment used page_id instead of item_id. Keep its visible output unchanged
  // in the fixture and map it to the review API format here.
  const messages = samepage.map(({ message_id, role, content }) => {
    const answer = JSON.parse(content) as {
      findings: { page_id: string; spanish_meaning: string; review: string }[];
    };
    return {
      message_id,
      role,
      content: {
        findings: answer.findings.map(({ page_id, spanish_meaning, review }) => ({
          item_id: page_id,
          conclusion: spanish_meaning,
          recommended_action: review,
        })),
      },
    };
  });

  const { baseline } = readReviewTrace(messages);
  assert.equal(baseline.earlierMessageId, samepage[0].message_id);
  assert.equal(baseline.finalMessageId, samepage[1].message_id);
  assert.equal(baseline.changes.length, 1);
  const [change] = baseline.changes;
  assert.equal(change.itemId, "M6");
  assert.deepEqual(change.fields, ["removed"]);
  assert.match(change.before?.conclusion ?? "", /one million ad valorem/);
  assert.equal(change.after, null);
});

test("the baseline distinguishes action and conclusion edits from additions and presentation changes", () => {
  const { baseline } = readReviewTrace([
    { message_id: "draft", role: "assistant", content: {
      findings: [
        { item_id: "keep", conclusion: "Release is stable.", evidence_refs: ["source A"] },
        { item_id: "act", conclusion: "The record agrees.", recommended_action: "Wait." },
        { item_id: "edit", conclusion: "Beta.", recommended_action: "Wait." },
      ],
    } },
    { message_id: "final", role: "assistant", content: JSON.stringify({
      findings: [
        { item_id: "keep", conclusion: "**Release** is\n stable.", evidence_refs: ["source B"] },
        { item_id: "act", conclusion: "The record agrees.", recommended_action: "Proceed." },
        { item_id: "edit", conclusion: "Alpha.", recommended_action: "Test." },
        { item_id: "new", conclusion: "A new finding." },
      ],
    }) },
  ]);
  assert.deepEqual(baseline.changes.map(({ itemId, fields }) => [itemId, fields]), [
    ["act", ["recommendedAction"]],
    ["edit", ["conclusion", "recommendedAction"]],
    ["new", ["added"]],
  ]);
});

test("the baseline preserves meaningful underscores in code identifiers", () => {
  function compare(earlier: string, final: string) {
    return readReviewTrace([
      { message_id: "draft", role: "assistant", content: {
        findings: [{ item_id: "A", conclusion: earlier }],
      } },
      { message_id: "final", role: "assistant", content: {
        findings: [{ item_id: "A", conclusion: final }],
      } },
    ]).baseline.changes;
  }

  assert.deepEqual(compare("Call __init__().", "Call init()."), [{
    itemId: "A",
    fields: ["conclusion"],
    before: { conclusion: "Call __init__().", recommendedAction: "" },
    after: { conclusion: "Call init().", recommendedAction: "" },
  }]);
  assert.deepEqual(compare("Call `__init__()`.", "Call __init__()."), []);
  assert.deepEqual(compare("__Call the constructor__.", "Call the constructor."), []);
});

test("numeric operators survive Markdown normalization in both fields", () => {
  function compare(before: string, after: string) {
    const { baseline } = readReviewTrace([before, after].map((text, i) => ({
      message_id: String(i), role: "assistant", content: {
        findings: [{ item_id: "A", conclusion: text, recommended_action: text }],
      },
    })));
    return baseline.changes.flatMap(change => change.fields);
  }

  for (const [before, after] of [
    ["+ 50%", "- 50%"], ["> 10", "10"], ["Limit\n> **10**", "Limit\n10"],
    ["- .5", ".5"], ["+ $12", "$12"], ["> -3", "-3"],
    ["+ $ 50", "- $ 50"], ["+ USD 50", "- USD 50"], ["> $ 10", "$ 10"],
  ]) {
    assert.deepEqual(compare(before, after), ["conclusion", "recommendedAction"], before);
  }
  assert.deepEqual(compare("## Limit\n- Wait\n+ Retry\n> Pending\n* 10 days", "Limit Wait Retry Pending 10 days"), []);
  assert.deepEqual(compare("> **10**", "> 10"), []);
  assert.deepEqual(compare("- API 50\n+ USD rates\n> $ estimates", "API 50 USD rates $ estimates"), []);
});

test("both M1 message arrays go through the same decoder directly", () => {
  for (const capture of [kubernetes, berkeley]) {
    const { messages, baseline } = readReviewTrace(capture);
    assert.deepEqual(messages.map(({ message_id, role }) => [message_id, role]),
      capture.map(({ message_id, role }) => [message_id, role]));
    assert.equal(baseline.earlierMessageId, "M02");
    assert.equal(baseline.finalMessageId, "M06");
    assert.ok(baseline.changes.length > 0);
  }
});

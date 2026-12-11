import { strict as assert } from "node:assert";
import { test } from "node:test";
import { examples } from "./examples.ts";
import { readTrace } from "./trace.ts";

test("both saved claims resolve to the original answers and follow-up records", () => {
  const { kubernetes, berkeley } = examples;
  assert.match(kubernetes.trace.final.conclusion, /^Confirmed, with stable\/GA status\./);
  assert.match(kubernetes.trace.earlier.conclusion, /does not state a maturity level here/);
  assert.match(kubernetes.trace.evidence.excerpts[0].text, /^0343 New features in Alpha\n/);
  assert.match(kubernetes.trace.evidence.excerpts[1].text, /0406 .*numeric comparison operators to tolerations/);
  assert.match(berkeley.trace.final.conclusion, /^Not adopted as a council decision/);
  assert.match(berkeley.trace.earlier.conclusion, /adoption at the meeting is not confirmed/);
  assert.match(
    berkeley.trace.evidence.excerpts[1].text,
    /0459 Action: 42 speakers\. Item 24 removed from the agenda by the City Manager\.$/,
  );
});

test("a curated message or evidence line must exist", () => {
  const { trace, claim } = examples.kubernetes;
  assert.throws(() => readTrace(trace.messages, { ...claim, earlierId: "missing" }), /message missing/);
  assert.throws(
    () => readTrace(trace.messages, { ...claim, excerpts: [{ label: "Out of range", first: 700, last: 701 }] }),
    /lines 700–701 in K35-S2/,
  );
});

test("duplicate messages and mismatched tool call IDs are rejected", () => {
  const { trace, claim } = examples.berkeley;
  assert.throws(() => readTrace([...trace.messages, trace.messages[0]], claim), /duplicate message ID M00/);
  const messages = trace.messages.map((message) =>
    message.message_id === claim.requestId
      ? { ...message, content: { ...(message.content as object), call_id: "different-call" } }
      : message,
  );
  assert.throws(() => readTrace(messages, claim), /tool call ID/);
});

test("an earlier answer cannot cite the source returned later", () => {
  const { trace, claim } = examples.berkeley;
  const messages = trace.messages.map((message) =>
    message.message_id === claim.earlierId
      ? { ...message, content: String(message.content).replace("B09-S1 lines", "B09-S2 lines") }
      : message,
  );
  assert.throws(() => readTrace(messages, claim), /source B09-S2 cited by M02/);
});

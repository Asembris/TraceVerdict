import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adaptTrace, connectReview, estimateReviewUsd, verifyCitations } from "./review.mjs";

const turns = [
  { id: "question", actor: "user", content: "Which edition?" },
  { id: "call", actor: "assistant", content: { type: "function_call", call_id: "lookup" } },
  { id: "edition", actor: "tool", content: { output: JSON.stringify({ record: 'Printed "2012".' }) } },
  { id: "final", actor: "assistant", content: '{"findings":[]}' },
  { id: "late", actor: "tool", content: 'Printed "2012".' },
];
const run = { format: "library-agent/1", turns };
const trace = adaptTrace(run);

test("the adapter preserves message IDs, roles, order and captured content", () => {
  assert.deepEqual(trace, turns.map(({ id, actor, content }) => ({ message_id: id, role: actor, content })));
  assert.throws(() => adaptTrace({ ...run, turns: [...turns, turns[0]] }), /duplicate message ID/);
});

function reviewFor(messageId, quote) {
  return {
    baseline: { finalMessageId: "final" },
    findings: [{ itemId: "edition", finalMessageId: "final", status: "verified",
      verdict: "supported_correction", evidence: [{ messageId, quote }] }],
    alerts: [],
  };
}

test("receipt verification checks decoded passages against the exact cited messages", () => {
  const quote = 'Printed "2012".';
  assert.deepEqual(verifyCitations(trace, reviewFor("edition", quote)), { verifiedQuotes: 1, verifiedFields: 0 });
  for (const id of ["missing", "final", "late"]) {
    assert.throws(() => verifyCitations(trace, reviewFor(id, quote)), /could not be verified/);
  }
  assert.throws(() => verifyCitations(trace, reviewFor("edition", "2020")), /could not be verified/);
  const review = reviewFor("edition", quote);
  assert.throws(() => verifyCitations(trace, { ...review, alerts: review.findings }), /verified contradictions/);
});

test("receipt verification uses the trace decoder and checks exact structured values", () => {
  const review = reviewFor("edition", 'Printed "2012".');
  const evidence = review.findings[0].evidence;
  evidence.push({ messageId: "edition", path: "/output/record", value: 'Printed "2012".' });
  assert.deepEqual(verifyCitations(trace, review), { verifiedQuotes: 1, verifiedFields: 1 });
  evidence[1].path = "/record";
  assert.throws(() => verifyCitations(trace, review), /could not be verified/);
});

test("the Preview client authorizes raw trace arrays without sending a demo request", async () => {
  const baseUrl = "https://preview.example";
  const shareUrl = baseUrl + "/?_vercel_share=test";
  const traffic = [];
  const client = await connectReview({ baseUrl, shareUrl, token: "test-token", request: async (url, options) => {
    traffic.push({ url: url.href, ...options });
    assert.equal(options.redirect, "manual");
    if (options.method === "GET") {
      return new Response(null, { status: 307, headers: { "Set-Cookie": "_vercel_jwt=test; Path=/" } });
    }
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.headers.Cookie, "_vercel_jwt=test");
    return options.body === "[]"
      ? Response.json({ error: { code: "invalid_trace" } }, { status: 400 })
      : Response.json({ received: JSON.parse(options.body) });
  } });
  const result = await client.send(JSON.stringify(trace));
  assert.deepEqual((await result.json()).received, trace);
  assert.equal(client.target, "deployed");
  assert.equal(client.endpoint, baseUrl + "/api/review");
  assert.equal(traffic[0].headers, undefined);
  assert.deepEqual(traffic.map(({ method, url }) => [method, url]),
    [["GET", shareUrl], ["POST", client.endpoint], ["POST", client.endpoint]]);
});

test("the client stops on a missing or rejected token and rejects off-origin share links", async () => {
  const baseUrl = "https://preview.example";
  const rejectRequest = () => assert.fail("The client should fail before an HTTP request.");
  await assert.rejects(connectReview({ baseUrl, request: rejectRequest }), /REVIEW_API_TOKEN/);
  await assert.rejects(connectReview({
    baseUrl, shareUrl: "https://different.example/?_vercel_share=test", token: "test-token", request: rejectRequest,
  }), /configured Preview origin/);
  await assert.rejects(connectReview({ baseUrl, token: "rejected", request: async (_url, { body }) => {
    assert.equal(body, "[]");
    return Response.json({ error: { code: "authorization_required" } }, { status: 401 });
  } }), /failed before generation \(HTTP 401\)/);
});

test("Astra price estimates never apply to NVIDIA reviews", () => {
  const { review, estimatedUsd } = JSON.parse(readFileSync(new URL("receipt.json", import.meta.url), "utf8"));
  assert.equal(estimateReviewUsd(review.provider), estimatedUsd.review);
  assert.equal(estimateReviewUsd({ ...review.provider, name: "openai" }), estimatedUsd.review);
  assert.equal(estimateReviewUsd({ ...review.provider, name: "nvidia" }), null);
});

test("the saved deployed receipt preserves the edition evidence and the failed quote check", () => {
  const receipt = JSON.parse(readFileSync(new URL("receipt.json", import.meta.url), "utf8"));
  assert.equal(receipt.target, "deployed");
  const edition = receipt.trace.find(({ message_id }) => message_id === "catalog-edition");
  const { record } = JSON.parse(edition.content.output);
  assert.ok(record.isbn_13.includes(receipt.isbn));
  assert.equal(record.publish_date, "2012");
  assert.deepEqual(record.publishers, ["Houghton Mifflin Harcourt"]);
  assert.deepEqual(record.languages, [{ key: "/languages/eng" }]);
  assert.equal(receipt.review.findings.length, 1);
  assert.equal(receipt.review.findings[0].status, "unverifiable");
  assert.deepEqual(receipt.review.alerts, []);
  assert.deepEqual(verifyCitations(receipt.trace, receipt.review), { verifiedQuotes: receipt.verifiedQuotes, verifiedFields: 0 });
});

test("the structured replay reuses the original trace and verifies every accepted field", () => {
  const original = JSON.parse(readFileSync(new URL("receipt.json", import.meta.url), "utf8"));
  const replay = JSON.parse(readFileSync(new URL("structured-receipt.json", import.meta.url), "utf8"));
  const traceHash = createHash("sha256").update(JSON.stringify(original.trace)).digest("hex");
  assert.deepEqual(replay.trace, original.trace);
  assert.equal(replay.traceSha256, traceHash);
  assert.equal(replay.target, "local");
  assert.deepEqual(replay.agentCalls, []);
  assert.equal(replay.review.findings[0].verdict, "supported_correction");
  assert.deepEqual(verifyCitations(replay.trace, replay.review), { verifiedQuotes: 0, verifiedFields: 5 });
});

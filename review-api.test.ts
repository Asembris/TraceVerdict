import { strict as assert } from "node:assert";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { handleReview as reviewRequest } from "./review-api.ts";
import { reservePublicReview } from "./review-access.ts";

const apiToken = "test-review-token";
function handleReview(input: Request, options: NonNullable<Parameters<typeof reviewRequest>[1]>) {
  return reviewRequest(input, { apiToken, ...options });
}

const earlier = { item_id: "A", conclusion: 'The record says "pending".' };
const trace = [
  { message_id: "draft", role: "assistant", content: { findings: [earlier] } },
  { message_id: "record", role: "tool", content: { output: JSON.stringify({ text: 'It says "Alpha".' }) } },
  { message_id: "final", role: "assistant", content: { findings: [] } },
];
const removal = {
  itemId: "A",
  change: "removed",
  finalMessageId: "final",
  verdict: "insufficient_evidence",
  reason: "The recorded follow-up does not resolve the earlier claim.",
  evidence: [{ messageId: "draft", quote: earlier.conclusion }],
};

function request(body: unknown, authorized = true) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (authorized) headers.set("Authorization", `Bearer ${apiToken}`);
  return new Request("http://localhost/api/review", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function completion(findings: unknown[]) {
  return Response.json({
    status: "completed",
    model: "gpt-6.2-astra",
    output: [
      { type: "reasoning" },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify({ findings }) }] },
    ],
    usage: { input_tokens: 200, output_tokens: 30 },
  });
}

test("the handler sends one bounded tool-free review and returns a verified removal", async () => {
  let calls = 0;
  const fetchProvider: typeof fetch = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(options?.method, "POST");
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, "gpt-6.2-astra");
    assert.equal(body.reasoning.effort, "medium");
    assert.equal(body.store, false);
    assert.equal(body.tools, undefined);
    assert.equal(body.max_output_tokens, 8000);
    const citationFormats = body.text.format.schema.properties.findings.items.properties.evidence.items.anyOf;
    assert.deepEqual(citationFormats.map(({ required }: { required: string[] }) => required), [
      ["messageId", "quote"], ["messageId", "path", "value"],
    ]);
    const payload = JSON.parse(body.input);
    assert.equal(payload.trace[1].role, "tool");
    assert.equal(payload.trace[1].content.output.text, 'It says "Alpha".');
    assert.deepEqual(payload.baseline.changes[0].fields, ["removed"]);
    return completion([removal]);
  };

  const response = await handleReview(request(trace), { apiKey: "test-key", fetchProvider });
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
  const body = await response.json();
  assert.deepEqual(body.findings, [{
    itemId: "A", finalMessageId: "final", status: "verified",
    verdict: removal.verdict, reason: removal.reason, evidence: removal.evidence,
  }]);
  assert.equal(body.provider.usage.inputTokens, 200);
  assert.deepEqual(body.alerts, []);
});

test("the provider payload ends with the selected final answer", async () => {
  const lateTool = { message_id: "late-result", role: "tool", content: "Evidence returned after the answer." };
  let outgoingBody = "";
  const response = await handleReview(request([...trace, lateTool]), {
    apiKey: "test-key",
    fetchProvider: async (_url, options) => {
      outgoingBody = String(options?.body);
      return completion([removal]);
    },
  });

  assert.equal(response.status, 200);
  const payload = JSON.parse(JSON.parse(outgoingBody).input);
  assert.equal(payload.baseline.finalMessageId, "final");
  assert.deepEqual(payload.trace.map(({ message_id }: { message_id: string }) => message_id), [
    "draft", "record", "final",
  ]);
  assert.deepEqual(payload.trace.at(-1), trace.at(-1));
});

test("a reported disappearance of a surviving item and an invalid quote are surfaced", async () => {
  const surviving = [...trace.slice(0, 2), {
    message_id: "final", role: "assistant", content: { findings: [{ item_id: "A", conclusion: "Stable." }] },
  }];
  for (const [review, issue] of [
    [removal, /still exists/],
    [{ ...removal, change: "revised", reason: "The finding was omitted from the final answer." }, /still exists/],
    [{
      ...removal, change: "revised", verdict: "contradicted",
      evidence: [{ messageId: "record", quote: 'It says "Beta".' }],
    }, /does not occur/],
  ] as const) {
    const response = await handleReview(request(surviving), {
      apiKey: "test-key", fetchProvider: async () => completion([review]),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.findings[0].status, "unverifiable");
    assert.match(body.findings[0].issue, issue);
    assert.deepEqual(body.alerts, []);
  }
});

test("unsafe integers in raw or decoded messages fail before any provider request", async () => {
  let calls = 0;
  const encoded = '{"ids":[9007199254740993]}';
  for (const content of [
    { ids: [Number.MAX_SAFE_INTEGER + 1] }, { ids: [Number.MIN_SAFE_INTEGER - 1] },
    encoded, { output: encoded }, { arguments: encoded }, "Task\n\n" + encoded,
    "```json\n" + encoded + "\n```", { output: '{"id":1e400}' },
  ]) {
    const response = await handleReview(request([trace[0], { ...trace[1], content }, trace[2]]), {
      apiKey: "test-key", fetchProvider: async () => { calls++; return completion([removal]); },
    });
    assert.equal(response.status, 400);
    const { error } = await response.json();
    assert.equal(error.code, "invalid_trace");
    assert.match(error.message, /strings/i);
  }
  assert.equal(calls, 0);
});

test("invalid, oversized and unconfigured requests do not call OpenAI", async () => {
  const fetchProvider: typeof fetch = async () => assert.fail("Unexpected provider request");
  const cases = [
    [request({}), "test-key", 400, "invalid_trace"],
    [request("x".repeat(193 * 1024)), "test-key", 413, "request_too_large"],
    [request(trace), "", 503, "provider_unconfigured"],
  ] as const;
  for (const [input, apiKey, status, code] of cases) {
    const response = await handleReview(input, { apiKey, fetchProvider });
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
  }
});

test("provider rejection, incomplete output and timeouts return an error without findings", async () => {
  const providers: [typeof fetch, number, string, number][] = [
    [async () => new Response("Upstream diagnostic with private data", { status: 429 }), 502, "provider_failure", 120_000],
    [async () => Response.json({ status: "incomplete" }), 502, "provider_failure", 120_000],
    [async (_url, options) => {
      await setTimeout(10_000, undefined, { signal: options?.signal ?? undefined });
      return completion([]);
    }, 504, "review_timeout", 50],
  ];
  for (const [fetchProvider, status, code, timeoutMs] of providers) {
    const response = await handleReview(request(trace), { apiKey: "test-key", fetchProvider, timeoutMs });
    assert.equal(response.status, status);
    const body = await response.json();
    assert.equal(body.error.code, code);
    assert.doesNotMatch(body.error.message, /private data/);
    assert.equal(body.findings, undefined);
  }
});

test("public calls cannot submit traces or override demo input", async () => {
  const fetchProvider: typeof fetch = async () => assert.fail("Unexpected provider call");
  const reserveDemo = async () => assert.fail("Unexpected reservation");
  for (const [body, status] of [
    [trace, 401],
    [{ example: "kubernetes", trace }, 400],
    [{ example: "unknown" }, 400],
  ] as const) {
    const result = await handleReview(request(body, false), { apiKey: "test-key", fetchProvider, reserveDemo });
    assert.equal(result.status, status);
  }
});

test("a demo spends only after a reservation and sends the server-owned example", async () => {
  const order: string[] = [];
  const response = await handleReview(request({ example: "berkeley" }, false), {
    apiKey: "test-key",
    reserveDemo: async () => { order.push("reserve"); return true; },
    fetchProvider: async (_url, options) => {
      order.push("provider");
      const payload = JSON.parse(JSON.parse(String(options?.body)).input);
      assert.equal(payload.trace.at(-1).message_id, "M06");
      assert.equal(payload.trace.find(({ message_id }: { message_id: string }) => message_id === "M05")
        .content.output.source_id, "B09-S2");
      return completion([]);
    },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(order, ["reserve", "provider"]);
});

test("a spent or unavailable public budget blocks direct demo calls before OpenAI", async () => {
  const fetchProvider: typeof fetch = async () => assert.fail("Unexpected provider call");
  for (const [reserveDemo, status, code] of [
    [async () => false, 429, "demo_limit_reached"],
    [async () => { throw new Error("Budget store offline"); }, 503, "demo_unavailable"],
  ] as const) {
    const result = await handleReview(request({ example: "kubernetes" }, false), {
      apiKey: "test-key", fetchProvider, reserveDemo,
    });
    assert.equal(result.status, status);
    assert.equal((await result.json()).error.code, code);
  }
});

test("the quota store reserves against one shared non-expiring counter atomically", async () => {
  const url = "https://quota.example";
  for (const result of [1, 0]) {
    const reserved = await reservePublicReview(new AbortController().signal, {
      url,
      token: "quota-token",
      request: async (target, options) => {
        assert.equal(target, url);
        assert.equal(options?.method, "POST");
        const [command, script, ...args] = JSON.parse(String(options?.body));
        assert.equal(command, "EVAL");
        assert.match(script, /GET[\s\S]*if used >=[\s\S]*INCR/);
        assert.doesNotMatch(script, /EXPIRE/);
        assert.deepEqual(args, [1, "traceverdict:m3:public-review-calls", 3]);
        return Response.json({ result });
      },
    });
    assert.equal(reserved, result === 1);
  }
});

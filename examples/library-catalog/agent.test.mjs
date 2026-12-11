import assert from "node:assert/strict";
import { test } from "node:test";
import { runCatalogAgent } from "./agent.mjs";

const isbn = "9780547773742";
const answer = (id) => ({
  type: "message", role: "assistant", id,
  content: [{ type: "output_text", text: JSON.stringify({
    findings: [{ item_id: isbn, conclusion: id, recommended_action: "", evidence_refs: [] }],
  }) }],
});

function mockCatalog(matching = true) {
  const order = [];
  const tool = {
    type: "function_call", id: "fc_edition", call_id: "call_edition",
    name: "read_catalog_edition", arguments: JSON.stringify({ isbn }),
  };
  let calls = 0;
  async function request(input, options) {
    const url = new URL(input);
    if (url.origin === "https://openlibrary.org") {
      assert.equal(options.method, "GET");
      order.push(url.pathname);
      if (url.pathname === "/search.json") {
        assert.equal(url.searchParams.get("q"), `isbn:${isbn}`);
        return Response.json({ docs: [{ title: "Catalog title", first_publish_year: 1900 }] });
      }
      assert.equal(url.pathname, `/isbn/${isbn}.json`);
      return Response.json({ key: "/books/OL1M", isbn_13: [matching ? isbn : "different-isbn"],
        title: "Catalog title", publish_date: "2020", publishers: ["Catalog publisher"] });
    }
    assert.equal(url.href, "https://api.openai.com/v1/responses");
    const body = JSON.parse(options.body);
    const output = [answer("msg_draft"), tool, answer("msg_final")][calls++];
    order.push(output.id);
    if (output === tool) {
      assert.equal(body.tool_choice.name, "read_catalog_edition");
    }
    if (output.id === "msg_final") {
      const result = body.input.find((item) => item.type === "function_call_output");
      assert.equal(result.call_id, tool.call_id);
      assert.equal(JSON.parse(result.output).record.languages, null);
      assert.ok(body.input.some((item) => item.content === answer("msg_draft").content[0].text));
    }
    return Response.json({ id: `resp_${calls}`, model: body.model, status: "completed",
      output: [output], usage: { input_tokens: 300, output_tokens: 100 } });
  }
  return { request, order };
}

test("the standalone agent uses real tool order and preserves a missing edition field", async () => {
  const { request, order } = mockCatalog();
  const run = await runCatalogAgent({ request, apiKey: "test-key" });
  assert.deepEqual(order, ["/search.json", "msg_draft", "fc_edition", `/isbn/${isbn}.json`, "msg_final"]);
  assert.equal(run.format, "library-agent/1");
  assert.equal(run.turns.find(({ id }) => id === "msg_draft").content, answer("msg_draft").content[0].text);
  assert.equal(run.turns.find(({ id }) => id === "msg_final").content, answer("msg_final").content[0].text);
  assert.equal(run.sources[1].publicUrl, "https://openlibrary.org/books/OL1M");
});

test("an ISBN mismatch stops the agent before a final answer call", async () => {
  const { request, order } = mockCatalog(false);
  await assert.rejects(runCatalogAgent({ request, apiKey: "test-key" }), /does not match the requested ISBN/);
  assert.deepEqual(order, ["/search.json", "msg_draft", "fc_edition", `/isbn/${isbn}.json`]);
});

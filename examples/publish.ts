import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decidePublication } from "../publication-gate.ts";
import { savedReviews } from "../saved-reviews.ts";
import type { Message } from "../trace.ts";
import kubernetes from "../traces/k35.json" with { type: "json" };
import berkeley from "../traces/b09.json" with { type: "json" };

export function publish(messages: Message[], review: unknown, destination: string) {
  const gate = decidePublication(messages, review);
  if (gate.decision === "ALLOW") {
    const final = messages.find(m => m.message_id === gate.finalMessageId)!;
    const answer = typeof final.content === "string" ? final.content : JSON.stringify(final.content);
    writeFileSync(destination, answer, { flag: "wx" });
  }
  return gate;
}

export function changedRecord() {
  const copy = structuredClone(berkeley);
  const tool = copy.find(m => m.message_id === "M05")?.content;
  const line = "0459 Action: 42 speakers.";
  if (typeof tool !== "object" || !("output" in tool) || !tool.output?.includes(line)) {
    throw new Error("Expected the cited Berkeley action record.");
  }
  tool.output = tool.output.replace(line, "0459 Action: 43 speakers.");
  return copy;
}

if (import.meta.main) {
  const directory = mkdtempSync(join(tmpdir(), "traceverdict-"));
  console.log("Local publication demo · no external writes");
  function run(name: string, messages: Message[], review: unknown) {
    const file = name + ".json";
    const { decision, reason } = publish(messages, review, join(directory, file));
    console.log(`${decision} · ${name} · ${reason} ${decision === "ALLOW" ? "Wrote " + file : "No file written."}`);
  }
  run("kubernetes", kubernetes, savedReviews.kubernetes.response);
  run("berkeley", berkeley, savedReviews.berkeley.response);
  console.log("Change one cited character in a copy of M05 line 0459 (42 → 43 speakers). Keep the review unchanged.");
  run("berkeley-edited", changedRecord(), savedReviews.berkeley.response);
  console.log("Output folder", directory);
}

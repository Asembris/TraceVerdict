import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { savedReviews } from "../saved-reviews.ts";
import kubernetes from "../traces/k35.json" with { type: "json" };
import berkeley from "../traces/b09.json" with { type: "json" };
import { changedRecord, publish } from "./publish.ts";

test("only the allowed final message reaches disk and one changed character cancels permission", t => {
  const dir = mkdtempSync(join(tmpdir(), "gate-test-"));
  t.after(() => {
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file));
    rmdirSync(dir);
  });
  const review = savedReviews.berkeley.response;
  const original = JSON.stringify(berkeley);
  const edited = changedRecord();
  assert.equal(JSON.stringify(berkeley), original);
  assert.equal(JSON.stringify(edited), original.replace("0459 Action: 42", "0459 Action: 43"));
  assert.deepEqual(review.alerts, []);

  const held = publish(kubernetes, savedReviews.kubernetes.response, join(dir, "hold.json"));
  assert.equal(held.decision, "HOLD");
  const invalid = publish(edited, review, join(dir, "edited.json"));
  assert.equal(invalid.decision, "HUMAN_REVIEW");
  assert.match(invalid.reason, /Quote does not occur in message M05/);
  assert.deepEqual(readdirSync(dir), []);

  const file = join(dir, "berkeley.json");
  const late = { message_id: "late", role: "tool", content: "After the final answer" };
  assert.equal(publish([...berkeley, late], review, file).decision, "ALLOW");
  assert.deepEqual(readdirSync(dir), ["berkeley.json"]);
  assert.equal(readFileSync(file, "utf8"), berkeley.find(m => m.message_id === "M06")?.content);
  assert.throws(() => publish(berkeley, review, file), { code: "EEXIST" });
});

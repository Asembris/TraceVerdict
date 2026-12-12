import { createHash } from "node:crypto";
import { examples } from "./examples.ts";
import { captureFinalAnswer } from "./publication-gate.ts";
import kubernetes from "./traces/reviews/k35.json" with { type: "json" };
import berkeley from "./traces/reviews/b09.json" with { type: "json" };
import type { ReviewResult } from "./review-result.ts";

// Recover the snapshot from the pinned review input, never from the publication candidate.
export function savedAnswer(id: keyof typeof savedReviews) {
  const messages = examples[id].trace.messages;
  const hash = createHash("sha256").update(JSON.stringify(messages)).digest("hex");
  return hash === savedReviews[id].inputHash ? captureFinalAnswer(messages) : undefined;
}

// Captured once per input from the M2 production endpoint, with both bodies kept verbatim.
export const capture = {
  date: "2026-12-11",
  endpoint: "POST /api/review",
  commit: "e4ae7c6a889b53f669550a06b9211234d58d64cd",
};

export const savedReviews = {
  kubernetes: {
    response: kubernetes as ReviewResult,
    inputHash: "12df095997d009cb00448ee17f20a50ede7ab055db9892eb0f2a99e60863a704",
    responseHash: "b2a0d50f9135e5183b6e10d8870cb7b7ace35047f20796e8f516e245af725d64",
  },
  berkeley: {
    response: berkeley as ReviewResult,
    inputHash: "4b70680ae3a140f24f87f5531a9fc75f145d2608b5d7d7165f3117acf93a4d97",
    responseHash: "710b2ff3a19bfd88fcc360f2c111ba69e345a76cefd6c2da4f793dc8b3ae94de",
  },
};

import type { ReviewedFinding } from "./review-findings.ts";
import type { readReviewTrace } from "./review-trace.ts";

export type ReviewResult = {
  baseline: ReturnType<typeof readReviewTrace>["baseline"];
  findings: ReviewedFinding[];
  alerts: ReviewedFinding[];
  provider: {
    // Historical OpenAI responses predate provider selection.
    name?: "openai" | "nvidia";
    model: string;
    latencyMs: number;
    usage: {
      inputTokens: number | null;
      cachedInputTokens: number | null;
      outputTokens: number | null;
      reasoningTokens: number | null;
    };
  };
};

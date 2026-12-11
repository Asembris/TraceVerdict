import type { ReviewedFinding } from "../review-findings";

const labels = {
  contradicted: { text: "Contradiction", tone: "contradicted" },
  supported_correction: { text: "Supported correction", tone: "supported" },
  insufficient_evidence: { text: "Insufficient evidence", tone: "insufficient" },
} as const;

export function reviewLabel(finding: ReviewedFinding | undefined) {
  return finding?.status === "verified"
    ? labels[finding.verdict]
    : { text: "Failed verification", tone: "unverifiable" } as const;
}

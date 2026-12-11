import { isRecord, type BaselineChange, type readReviewTrace } from "./review-trace.ts";
import { matchesEvidence, readEvidence, shortText, type Evidence } from "./review-evidence.ts";

export const verdicts = ["supported_correction", "contradicted", "insufficient_evidence"] as const;
type Verdict = (typeof verdicts)[number];
type ReviewTrace = ReturnType<typeof readReviewTrace>;

export type ReviewedFinding = { itemId: string; finalMessageId: string } & (
  | { status: "verified"; verdict: Verdict; reason: string; evidence: Evidence[] }
  | { status: "unverifiable"; issue: string }
);

export class InvalidReview extends Error {}

const claimsOmission = /\b(?:finding|item) (?:was |is )?(?:absent|missing|omitted|dropped|disappeared) (?:from|in) the final (?:answer|response|findings)\b/i;

function verifyFinding(
  trace: ReviewTrace,
  change: BaselineChange,
  output: Record<string, unknown>[],
): ReviewedFinding {
  const { earlierMessageId, finalMessageId } = trace.baseline;
  const keys = { itemId: change.itemId, finalMessageId };
  const unverified = (issue: string): ReviewedFinding => ({ ...keys, status: "unverifiable", issue });
  if (output.length !== 1) return unverified("The reviewer must return exactly one result for this change.");

  const [finding] = output;
  const kind = !change.before ? "added" : !change.after ? "removed" : "revised";
  if (change.after && (finding.change === "removed" ||
      (typeof finding.reason === "string" && claimsOmission.test(finding.reason)))) {
    return unverified("The finding still exists in the final answer.");
  }
  if (finding.change !== kind || finding.finalMessageId !== finalMessageId) {
    return unverified("The reviewer used the wrong change type or final message.");
  }
  const verdict = verdicts.find((value) => value === finding.verdict);
  if (!verdict || !shortText(finding.reason, 600) || !Array.isArray(finding.evidence) || finding.evidence.length > 6) {
    return unverified("The reviewer returned an invalid verdict, reason, or evidence list.");
  }

  const evidence: Evidence[] = [];
  const finalIndex = trace.messages.findIndex((message) => message.message_id === finalMessageId);
  const earlierIndex = trace.messages.findIndex((message) => message.message_id === earlierMessageId);
  let hasSource = false;
  let hasInterveningSource = false;
  for (const raw of finding.evidence) {
    const ref = readEvidence(raw);
    if (!ref) {
      return unverified("An evidence reference needs a valid message ID and a quote or scalar field.");
    }
    const index = trace.messages.findIndex((message) => message.message_id === ref.messageId);
    if (index < 0) return unverified(`Cited message ${ref.messageId} does not exist.`);
    if (index >= finalIndex) return unverified(`Cited message ${ref.messageId} was unavailable before the final answer.`);
    const message = trace.messages[index];
    if (!matchesEvidence(message.content, ref)) {
      return unverified("quote" in ref
        ? `Quote does not occur in message ${ref.messageId}.`
        : `Field path or value does not match in message ${ref.messageId}.`);
    }
    if (message.role !== "assistant") {
      hasSource = true;
      if (index > earlierIndex) hasInterveningSource = true;
    }
    evidence.push(ref);
  }

  const earlier = change.before;
  if (kind === "removed" && earlier && !evidence.some((ref) =>
    "quote" in ref && ref.messageId === earlierMessageId &&
    (earlier.conclusion.includes(ref.quote) || earlier.recommendedAction.includes(ref.quote)),
  )) {
    return unverified("A removal needs a quote from the earlier finding.");
  }
  if (verdict === "supported_correction" && !hasInterveningSource) {
    return unverified("A supported correction needs evidence from between the two answers.");
  }
  if (verdict === "contradicted" && !hasSource) {
    return unverified("A contradiction needs a citation from a source in the trace.");
  }
  return { ...keys, status: "verified", verdict, reason: finding.reason, evidence };
}

export function verifyReview(trace: ReviewTrace, output: unknown) {
  if (!isRecord(output) || !Array.isArray(output.findings) || output.findings.length > 48) {
    throw new InvalidReview("The reviewer returned an invalid findings array.");
  }
  const byItem = new Map<string, Record<string, unknown>[]>();
  for (const finding of output.findings) {
    if (!isRecord(finding) || !shortText(finding.itemId, 128)) {
      throw new InvalidReview("The reviewer returned a finding without a valid item ID.");
    }
    const prior = byItem.get(finding.itemId) ?? [];
    prior.push(finding);
    byItem.set(finding.itemId, prior);
  }
  const findings = trace.baseline.changes.map((change) => {
    const result = verifyFinding(trace, change, byItem.get(change.itemId) ?? []);
    byItem.delete(change.itemId);
    return result;
  });
  for (const itemId of byItem.keys()) {
    findings.push({
      itemId,
      finalMessageId: trace.baseline.finalMessageId,
      status: "unverifiable",
      issue: "There is no baseline change for this item.",
    });
  }
  const alerts = findings.filter((finding) => finding.status === "verified" && finding.verdict === "contradicted");
  return { findings, alerts };
}

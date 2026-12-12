import { verifyReview } from "./review-findings.ts";
import { shortText } from "./review-evidence.ts";
import { isRecord, readReviewTrace } from "./review-trace.ts";

export type PublicationDecision =
  | { decision: "HOLD" | "HUMAN_REVIEW"; reason: string }
  | { decision: "ALLOW"; reason: string; finalMessageId: string; answer: string };

function human(reason: string): PublicationDecision {
  return { decision: "HUMAN_REVIEW", reason };
}

// Compare the submitted baseline with the recomputed one, independent of JSON key order.
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameData(v, b[i]));
  }
  return isRecord(a) && isRecord(b) && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

function publicationInput(messages: unknown) {
  const trace = readReviewTrace(messages);
  // Preserve the exact publishable content, including fields outside the baseline.
  const index = trace.messages.findIndex(m => m.message_id === trace.baseline.finalMessageId);
  const { content } = (messages as { content: unknown }[])[index];
  const answer = typeof content === "string" ? content : JSON.stringify(content);
  return { trace, answer };
}

// Capture once from the input sent for review, before the candidate can change.
export function captureFinalAnswer(messages: unknown): string {
  return publicationInput(messages).answer;
}

export function decidePublication(messages: unknown, review: unknown, reviewedAnswer: string | undefined): PublicationDecision {
  try {
    const { trace, answer } = publicationInput(messages);
    const { changes, finalMessageId } = trace.baseline;
    if (!isRecord(review) || !Array.isArray(review.findings) || review.findings.length > 48) {
      return human("The review is missing or invalid.");
    }
    if (!sameData(trace.baseline, review.baseline)) return human("The review does not match the trace.");
    if (typeof reviewedAnswer !== "string" || answer !== reviewedAnswer) {
      return human("The reviewed final answer is missing or has changed.");
    }
    if (!changes.length) return human("There are no changed items to verify.");

    // The API omits change kind. Restore it from the trace, never from the caller.
    const replay = [];
    let unresolved: string | undefined;
    for (const finding of review.findings) {
      if (!isRecord(finding) || !shortText(finding.itemId, 128)) continue;
      const change = changes.find(c => c.itemId === finding.itemId);
      if (!change || finding.status !== "verified") {
        unresolved ??= finding.itemId;
        replay.push({ itemId: finding.itemId });
        continue;
      }
      const kind = !change.before ? "added" : !change.after ? "removed" : "revised";
      replay.push({ change: kind, ...finding });
    }
    const { findings, alerts } = verifyReview(trace, { findings: replay });
    if (alerts.length) {
      return { decision: "HOLD", reason: `${alerts[0].itemId} contradicts the logged evidence.` };
    }
    if (review.error || replay.length !== review.findings.length) return human("The review contains invalid results.");
    if (unresolved) return human(`The review has no verified change for ${unresolved}.`);
    for (const finding of findings) {
      if (finding.status !== "verified") return human(`${finding.itemId} — ${finding.issue}`);
      if (finding.verdict !== "supported_correction") return human(`${finding.itemId} has insufficient evidence.`);
    }
    if (!Array.isArray(review.alerts) || review.alerts.length) return human("The reported alerts are inconsistent.");
    return {
      decision: "ALLOW", finalMessageId, answer: reviewedAnswer,
      reason: changes.length === 1 ? "The change is a verified correction." : `All ${changes.length} changes are verified corrections.`,
    };
  } catch {
    return human("The trace or review failed validation.");
  }
}

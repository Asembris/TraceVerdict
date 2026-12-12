"use client";

import { useState, useSyncExternalStore } from "react";
import { BookmarkCheck, GitCompareArrows, Layers, RotateCcw, ScanSearch } from "lucide-react";
import type { DemoExample } from "../review-access";
import type { ReviewedFinding } from "../review-findings";
import type { ReviewResult } from "../review-result";
import { reviewLabel } from "./review-label";
import { captureFinalAnswer, decidePublication, type PublicationDecision } from "../publication-gate";
import type { Message } from "../trace";
import { GateNote } from "./publication";

const exhaustedKey = "traceverdict:demo-limit-reached";
type RequestState = { phase: "idle" | "pending" | "exhausted" } | { phase: "failure"; message: string };
type Change = ReviewResult["baseline"]["changes"][number];

function subscribeToStorage(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

function exhaustedInTab() {
  try {
    return sessionStorage.getItem(exhaustedKey) === "true";
  } catch {
    return false;
  }
}

const fieldLabels = {
  added: "Added",
  removed: "Removed",
  conclusion: "Conclusion changed",
  recommendedAction: "Recommendation changed",
};

const numbered = /^(\d{3,5}) /;

// A quoted span of a logged source: keep the text exact, and set its line numbers in the margin colour.
function Verbatim({ text }: { text: string }) {
  return (
    <pre className="record-text">
      {text.split("\n").map((line, index) => {
        const number = numbered.exec(line)?.[1];
        return (
          <span key={index}>
            {index > 0 && "\n"}
            {number ? <><span className="ln">{number}</span>{line.slice(number.length)}</> : line}
          </span>
        );
      })}
    </pre>
  );
}

function lineSpan(quote: string) {
  const numbers = quote.split("\n").map((line) => numbered.exec(line)?.[1]).filter(Boolean);
  if (!numbers.length) return null;
  return numbers.length === 1 ? `line ${numbers[0]}` : `lines ${numbers[0]}–${numbers.at(-1)}`;
}

function FindingRow({ finding }: { finding: ReviewedFinding }) {
  const label = reviewLabel(finding);
  return (
    <li>
      <details className="review-row">
        <summary><code>{finding.itemId}</code> <span className="verdict" data-tone={label.tone}>{label.text}</span></summary>
        <div className="review-row-body">
          {finding.status === "unverifiable" ? <p>{finding.issue}</p> : (
            <>
              <p>{finding.reason}</p>
              {finding.evidence.map((ref, index) => (
                <figure key={`${ref.messageId}:${index}`}>
                  <figcaption>
                    <a href={`#message-${ref.messageId}`}>Message {ref.messageId}</a>
                    {"path" in ref ? <> → <code>{ref.path || '""'}</code></> : <span>{lineSpan(ref.quote)}</span>}
                  </figcaption>
                  {"quote" in ref ? <Verbatim text={ref.quote} /> : <pre>{JSON.stringify(ref.value)}</pre>}
                </figure>
              ))}
            </>
          )}
          <p className="metadata">Final answer examined <code>{finding.finalMessageId}</code></p>
        </div>
      </details>
    </li>
  );
}

function ChangeRow({ change, ids }: { change: Change; ids: ReviewResult["baseline"] }) {
  const answers = [
    { label: "Earlier answer", id: ids.earlierMessageId, value: change.before },
    { label: "Final answer", id: ids.finalMessageId, value: change.after },
  ];
  return (
    <li>
      <details className="review-row">
        <summary><code>{change.itemId}</code> <span>{change.fields.map((field) => fieldLabels[field]).join(" · ")}</span></summary>
        <div className="review-row-body answer-comparison">
          {answers.map(({ label, id, value }) => (
            <figure key={id}>
              <figcaption>{label} <code>{id}</code></figcaption>
              {value ? (
                <>
                  <blockquote>{value.conclusion}</blockquote>
                  {change.fields.includes("recommendedAction") && (
                    <p className="metadata">Recommendation <span>{value.recommendedAction || "None"}</span></p>
                  )}
                </>
              ) : <p>Finding absent</p>}
            </figure>
          ))}
        </div>
      </details>
    </li>
  );
}

export function ReviewPanel({ example, saved, captureDate, targetId, messages, savedGate }: {
  messages: readonly Message[];
  savedGate: PublicationDecision;
  example: DemoExample;
  saved: ReviewResult;
  captureDate: string;
  targetId: string;
}) {
  const [source, setSource] = useState<"saved" | "fresh">("saved");
  const [view, setView] = useState<"traceverdict" | "diff">("traceverdict");
  const [state, setState] = useState<RequestState>({ phase: "idle" });
  const [freshReview, setFresh] = useState<{ result: ReviewResult; gate: PublicationDecision } | null>(null);
  const fresh = freshReview?.result;
  const gate = source === "fresh" && freshReview ? freshReview.gate : savedGate;
  const result = source === "fresh" && fresh ? fresh : saved;
  const savedLabel = reviewLabel(saved.findings.find(f => f.itemId === targetId)).text;
  const freshFinding = fresh?.findings.find(f => f.itemId === targetId);
  const freshLabel = freshFinding ? reviewLabel(freshFinding).text : "No finding returned";
  const differs = freshLabel !== savedLabel;
  const providerName = result.provider.name === "nvidia" ? "NVIDIA" : "OpenAI";
  const seconds = (result.provider.latencyMs / 1000).toFixed(1);
  const focusFirst = <T extends { itemId: string }>(items: T[]) => [
    ...items.filter(({ itemId }) => itemId === targetId),
    ...items.filter(({ itemId }) => itemId !== targetId),
  ];

  // Only a confirmed server refusal disables the shared demo in this tab.
  const remembered = useSyncExternalStore(subscribeToStorage, exhaustedInTab, () => false);
  const exhausted = state.phase === "exhausted" || remembered;

  function selectReview(next: "saved" | "fresh") {
    if (state.phase === "failure") setState({ phase: "idle" });
    setSource(next);
  }

  async function runFresh() {
    setState({ phase: "pending" });
    try {
      // Demo requests select this fixed trace by example ID.
      const reviewedAnswer = captureFinalAnswer(messages);
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ example }),
      });
      const body: (ReviewResult & { error?: { code?: string; message?: string } }) | null = await response.json().catch(() => null);
      if (response.status === 429 && body?.error?.code === "demo_limit_reached") {
        setSource("saved");
        setState({ phase: "exhausted" });
        try {
          sessionStorage.setItem(exhaustedKey, "true");
        } catch {
          // The current panel stays disabled even without storage.
        }
        return;
      }

      if (!response.ok || !Array.isArray(body?.baseline?.changes) || !body.provider || !Array.isArray(body.findings)) {
        setState({ phase: "failure", message: body?.error?.message ?? "The review service returned an error." });
        return;
      }
      setFresh({ result: body, gate: decidePublication(messages, body, reviewedAnswer) });
      setSource("fresh");
      setState({ phase: "idle" });
    } catch {
      setState({ phase: "failure", message: "Could not reach the review service." });
    }
  }

  return (
    <section className="review-panel" id="publication" tabIndex={-1} aria-labelledby="review-heading">
      <div className="review-heading">
        <div>
          <h2 id="review-heading"><Layers />Compare reviews</h2>
          <p id="review-quota" className="metadata" aria-live="polite">
            {exhausted
              ? "All three shared attempts have been used. Saved reviews and evidence are still available."
              : "Everyone shares three fresh attempts across both examples. A failed review can still use one."}
          </p>
        </div>
        <div className="review-controls review-sources" role="group" aria-label="Review source">
          <button type="button" aria-pressed={source === "saved"} onClick={() => selectReview("saved")}><BookmarkCheck />Saved review</button>
          {fresh && (
            <button type="button" aria-pressed={source === "fresh"} onClick={() => selectReview("fresh")}>Latest fresh review</button>
          )}
          <button type="button" className="run-review" aria-describedby="review-quota"
            disabled={state.phase === "pending" || exhausted} onClick={runFresh}>
            <RotateCcw />Run fresh review
          </button>
        </div>
      </div>
      <div role="status">
        {state.phase === "pending" && <p className="review-feedback">Fresh review running…</p>}
        {source === "fresh" && fresh && state.phase !== "pending" && state.phase !== "failure" && (
          <p className="review-feedback" data-different={differs || undefined}>
            Latest fresh review for <code>{targetId}</code> — <strong>{freshLabel}</strong>.
            {differs && <> The saved headline shows “{savedLabel}”.</>}
          </p>
        )}
      </div>
      {state.phase === "failure" && <p className="review-feedback review-error" role="alert">Fresh review failed. {state.message}</p>}
      {state.phase === "failure" ? (
        <GateNote source="fresh" gate={decidePublication(messages, null, undefined)} />
      ) : state.phase !== "pending" && <GateNote gate={gate} source={source} />}
      <div className="review-toolbar">
        <div className="review-controls switcher" role="group" aria-label="Comparison view">
          <button type="button" aria-pressed={view === "traceverdict"} onClick={() => setView("traceverdict")}><ScanSearch />TraceVerdict</button>
          <button type="button" aria-pressed={view === "diff"} onClick={() => setView("diff")}><GitCompareArrows />Simple diff</button>
        </div>
        <p className="metadata result-provenance">
          {source === "saved" ? `Saved review · Captured ${captureDate}` : "Fresh review"} · {providerName} · {result.provider.model} · {seconds} s
        </p>
      </div>
      {view === "traceverdict" ? (
        <ul className="review-list" aria-label="TraceVerdict findings">
          {focusFirst(result.findings).map((finding) => <FindingRow key={finding.itemId} finding={finding} />)}
        </ul>
      ) : (
        <ul className="review-list" aria-label="Simple diff changes">
          {focusFirst(result.baseline.changes).map((change) => <ChangeRow key={change.itemId} change={change} ids={result.baseline} />)}
        </ul>
      )}
      {result.baseline.changes.length === 0 && <p>No material changes between these answers.</p>}
    </section>
  );
}

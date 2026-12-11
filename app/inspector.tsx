import Link from "next/link";
import { examples } from "../examples";
import { capture, savedReviews } from "../saved-reviews";
import { reviewLabel } from "./review-label";
import { ReviewPanel } from "./review-panel";

type ExampleKey = keyof typeof examples;
type Trace = (typeof examples)[ExampleKey]["trace"];
type Source = Trace["task"]["source"];

function PublicSource({ source }: { source: Source }) {
  return (
    <a href={source.url} target="_blank" rel="noreferrer">
      Open public source ({source.id})
    </a>
  );
}

function Snapshot({ source }: { source: Source }) {
  return (
    <>
      <p><PublicSource source={source} /></p>
      <p className="hash">SHA-256 <code>{source.sha256}</code></p>
      <pre className="snapshot" tabIndex={0} aria-label={`Full logged source ${source.id}`}>
        {source.text}
      </pre>
    </>
  );
}

function Citations({ refs }: { refs: string[] }) {
  return <p className="metadata">Cited in the answer <span>{refs.join(" · ")}</span></p>;
}

function Timeline({ trace }: { trace: Trace }) {
  const names: Record<string, string> = {
    [trace.task.id]: "User task and initial source",
    [trace.earlier.id]: "Earlier answer",
    [trace.request.message_id]: "Tool request",
    [trace.evidence.id]: "Tool result",
    [trace.final.id]: "Final answer",
  };
  return (
    <section className="timeline" aria-labelledby="trace-heading">
      <h2 id="trace-heading">Trace messages</h2>
      <ol>
        {trace.messages.map(({ message_id: id, role, content }) => (
          <li key={id}>
            <details id={`message-${id}`} data-message-id={id}>
              <summary>
                <span>{names[id] ?? (role === "developer" ? "Developer instructions" : "User message")}</span>
                <code>{id}</code>
              </summary>
              <div className="message-body">
                {id === trace.task.id ? (
                  <>
                    <p className="verbatim">{trace.task.text}</p>
                    <Snapshot source={trace.task.source} />
                  </>
                ) : id === trace.evidence.id ? (
                  <>
                    <p className="hash">Call ID <code>{trace.evidence.callId}</code></p>
                    <Snapshot source={trace.evidence.source} />
                  </>
                ) : (
                  <pre>{typeof content === "string" ? content : JSON.stringify(content, null, 2)}</pre>
                )}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Inspector({ active }: { active: ExampleKey }) {
  const { name, runId, topic, itemLabel, headlineLine, trace, claim } = examples[active];
  const { task, earlier, final, evidence } = trace;
  const saved = savedReviews[active].response;
  const finding = saved.findings.find(({ itemId }) => itemId === claim.itemId);
  const verdict = reviewLabel(finding);
  const agentStatement = final.conclusion.match(/^.*?\.(?=\s|$)/)?.[0] ?? final.conclusion;
  const loggedStatement = evidence.source.lines[headlineLine - 1].replace(/^\d+ /, "");

  return (
    <>
      <header className="topbar">
        <div className="frame topbar-inner">
          <Link className="brand" href="/">TraceVerdict</Link>
          <nav aria-label="Saved runs">
            <Link href="/" aria-current={active === "kubernetes" ? "page" : undefined}>Kubernetes</Link>
            <Link href="/berkeley" aria-current={active === "berkeley" ? "page" : undefined}>Berkeley</Link>
          </nav>
        </div>
      </header>

      <main className="frame">
        <div className="case-heading">
          <p className="metadata">Curated example <span aria-hidden="true">·</span> {itemLabel} <span aria-hidden="true">·</span> <code>{runId}</code></p>
          <h1>{name} <span>{topic}</span></h1>
        </div>

        <section className="judgment" aria-labelledby="decision-heading">
          <div className="judgment-heading">
            <h2 className="verdict" data-tone={verdict.tone} id="decision-heading">{verdict.text}</h2>
            <span className="metadata">Saved review</span>
          </div>
          <div className="claim-comparison">
            <figure>
              <figcaption>Agent’s final answer <code>{final.id}</code></figcaption>
              <blockquote data-testid="agent-statement">{agentStatement}</blockquote>
            </figure>
            <figure>
              <figcaption>Logged source <code>{evidence.id}</code></figcaption>
              <blockquote data-testid="logged-statement">{loggedStatement}</blockquote>
            </figure>
          </div>
          {finding && <p className="judgment-reason">{finding.status === "verified" ? finding.reason : finding.issue}</p>}

          <details className="inspect-evidence" id="evidence">
            <summary>Inspect evidence</summary>
            <div className="evidence-body">
              <p className="source-links">
                <PublicSource source={evidence.source} />
                <a href={`#message-${evidence.id}`}>Full result in trace</a>
              </p>
              {evidence.excerpts.map(({ first, last, label, text }) => (
                <figure key={first}>
                  <figcaption>{label} <code>{evidence.id}</code> <span>Lines {first}–{last}</span></figcaption>
                  <pre data-testid={`evidence-${first}`}>{text}</pre>
                </figure>
              ))}
              <div className="answer-comparison">
                <figure>
                  <figcaption>Earlier answer <code>{earlier.id}</code></figcaption>
                  <blockquote data-testid="earlier-quote">{earlier.conclusion}</blockquote>
                  <Citations refs={earlier.evidenceRefs} />
                </figure>
                <figure>
                  <figcaption>Final answer <code>{final.id}</code></figcaption>
                  <blockquote data-testid="final-quote">{final.conclusion}</blockquote>
                  <Citations refs={final.evidenceRefs} />
                </figure>
              </div>
            </div>
          </details>
        </section>

        <ReviewPanel key={active} example={active} saved={saved} captureDate={capture.date} targetId={claim.itemId} />
        <Timeline trace={trace} />
      </main>
    </>
  );
}

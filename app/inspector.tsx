import { EvidenceDisclosure } from "./evidence-disclosure";
import { Intro } from "./intro";
import Link from "next/link";
import {
  ArrowDown, ArrowUpRight, Bot, EqualNot, FileText, Landmark,
  ListTree, ShipWheel, Check, MessagesSquare,
} from "lucide-react";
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
    <section className="timeline" id="trace" aria-labelledby="trace-heading">
      <h2 id="trace-heading"><MessagesSquare />Trace messages</h2>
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

function Highlight({ text, phrase }: { text: string; phrase: string }) {
  const index = text.indexOf(phrase);
  if (index === -1) return text;
  return <>{text.slice(0, index)}<mark>{phrase}</mark>{text.slice(index + phrase.length)}</>;
}

function Landscape() {
  return (
    <div className="landscape" aria-hidden="true">
      <div className="print">
        <div className="sun" />
        <div className="peaks" />
        <div className="flock"><i /><i /><i /><i /><i /></div>
      </div>
    </div>
  );
}

export function Inspector({ active }: { active: ExampleKey }) {
  const { name, runId, topic, itemLabel, headlineLine, trace, claim } = examples[active];
  const { earlier, final, evidence } = trace;
  const saved = savedReviews[active].response;
  const finding = saved.findings.find(({ itemId }) => itemId === claim.itemId);
  const verdict = reviewLabel(finding);
  const agentStatement = final.conclusion.match(/^.*?\.(?=\s|$)/)?.[0] ?? final.conclusion;
  const loggedStatement = evidence.source.lines[headlineLine - 1].replace(/^\d+ /, "");
  const kubernetes = active === "kubernetes";
  const claimPhrase = kubernetes ? "stable/GA" : "Not adopted";
  const sourcePhrase = kubernetes ? "Alpha" : "Item 24 removed";
  const reason = finding?.status === "verified" ? finding.reason : finding?.issue;
  const summary = reason?.match(/^.*?\.(?=\s|$)/)?.[0] ?? reason;

  return (
    <>
      {kubernetes && agentStatement.includes(claimPhrase) && loggedStatement.includes(sourcePhrase) && (
        <Intro claim={claimPhrase} source={sourcePhrase} claimId={final.id} sourceId={evidence.id} item={itemLabel} />
      )}
      <header className="topbar">
        <div className="frame topbar-inner">
          <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true" />TraceVerdict</Link>
          <nav aria-label="Saved runs">
            <Link href="/" aria-current={kubernetes ? "page" : undefined}><ShipWheel />Kubernetes</Link>
            <Link href="/berkeley" aria-current={!kubernetes ? "page" : undefined}><Landmark />Berkeley</Link>
          </nav>
          <a className="trace-link" href="#trace"><ListTree />View trace<ArrowDown /></a>
        </div>
      </header>

      <main data-case={active}>
        <section className="judgment" aria-labelledby="decision-heading">
          <div className="case-heading">
            <Landscape />
            <div className="frame">
              <p className="case-meta">Curated example <span>/</span> {runId} <span>/</span> {itemLabel}</p>
              <h1>{name} <span>{topic}</span></h1>
              <h2 id="decision-heading">{verdict.text}<span aria-hidden="true">.</span></h2>
            </div>
          </div>
          <div className="frame comparison-sheet">
            <div className="claim-comparison">
              <figure>
                <figcaption><Bot />Agent’s final answer <code>{final.id}</code></figcaption>
                <blockquote data-testid="agent-statement"><Highlight text={agentStatement} phrase={claimPhrase} /></blockquote>
              </figure>
              <span className="relation" aria-hidden="true">{kubernetes ? <EqualNot /> : <Check />}</span>
              <figure>
                <figcaption><FileText />Logged source <code>{evidence.id}</code></figcaption>
                <blockquote data-testid="logged-statement"><Highlight text={loggedStatement} phrase={sourcePhrase} /></blockquote>
              </figure>
            </div>
            <div className="decision-row">
              <p className="judgment-reason">{summary}</p>
              <EvidenceDisclosure>
                <div className="evidence-body">
                  <h3>Logged evidence</h3>
                  <p className="source-links">
                    <PublicSource source={evidence.source} />
                    <a href={`#message-${evidence.id}`}>Full result in trace<ArrowUpRight /></a>
                  </p>
                  {evidence.excerpts.map(({ first, last, label, text }) => (
                    <figure key={first}>
                      <figcaption>{label} <code>{evidence.id}</code> <span>Lines {first}–{last}</span></figcaption>
                      <pre data-testid={`evidence-${first}`}><Highlight text={text} phrase={loggedStatement} /></pre>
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
                  <h3>Saved review</h3>
                  <p>{reason}</p>
                </div>
              </EvidenceDisclosure>
            </div>
          </div>
        </section>
        <div className="frame lower">
          <ReviewPanel key={active} example={active} saved={saved} captureDate={capture.date} targetId={claim.itemId} />
          <Timeline trace={trace} />
        </div>
      </main>
    </>
  );
}

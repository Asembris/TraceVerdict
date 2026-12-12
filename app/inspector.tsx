import { EvidenceDisclosure } from "./evidence-disclosure";
import { Intro } from "./intro";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, CornerDownRight } from "lucide-react";
import { examples } from "../examples";
import { capture, savedReviews } from "../saved-reviews";
import { reviewLabel } from "./review-label";
import { ReviewPanel } from "./review-panel";
import { RecordLine, Thread } from "./desk";
import { lineId } from "./line-id";

type ExampleKey = keyof typeof examples;
type Example = (typeof examples)[ExampleKey];
type Trace = Example["trace"];
type Source = Trace["task"]["source"];

const firstSentence = (text: string) => text.match(/^.*?\.(?=\s|$)/)?.[0] ?? text;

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
  return <p className="metadata">Cited in the answer <span>{refs.join(", ")}</span></p>;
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
      <h2 id="trace-heading">Trace messages</h2>
      <p className="section-lede">Every message the agent sent or received, in order, exactly as logged.</p>
      <ol>
        {trace.messages.map(({ message_id: id, role, content }) => (
          <li key={id} data-role={role}>
            <details id={`message-${id}`} data-message-id={id}>
              <summary>
                <code>{id}</code>
                <span>{names[id] ?? (role === "developer" ? "Developer instructions" : "User message")}</span>
                <span className="role">{role}</span>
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

function Highlight({ text, phrase, className, chip }: { text: string; phrase: string; className?: string; chip?: string }) {
  const index = text.indexOf(phrase);
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className={className} data-land={chip}>{phrase}</mark>
      {text.slice(index + phrase.length)}
    </>
  );
}

// One verbatim source line, split into its logged number and text so each can be styled.
function SourceLine({ line, text, phrase }: { line: string; text?: string; phrase?: string }) {
  const [number, ...rest] = line.split(" ");
  const body = rest.join(" ");
  return (
    <>
      <span className="ln">{number}</span>{" "}
      <span className="lt">{phrase ? <Highlight text={body} phrase={phrase} /> : text ?? body}</span>
    </>
  );
}

// The sentence pair at the top of the desk. Rendered twice: on the page, and inside the intro.
export function VerdictHead({ example, intro = false }: { example: Example; intro?: boolean }) {
  const { name, topic, itemLabel, headline } = example;
  const finding = savedReviews[example === examples.kubernetes ? "kubernetes" : "berkeley"]
    .response.findings.find(({ itemId }) => itemId === example.claim.itemId);
  const verdict = reviewLabel(finding);
  const Title = intro ? "p" : "h1";
  const Verdict = intro ? "p" : "h2";
  return (
    <div className="verdict-head" data-tone={verdict.tone} data-land="head" aria-hidden={intro || undefined}>
      <Title className="case-title">{name} <span>{topic}</span> <code>{itemLabel}</code></Title>
      <Verdict className="stamp" id={intro ? undefined : "decision-heading"}>{verdict.text}</Verdict>
      <p className="headline">
        <span data-phrase="record">
          {headline.record[0]}<mark className="pen highlighter">{headline.record[1]}</mark>{headline.record[2]}
        </span>{" "}
        <span data-phrase="agent">
          {headline.agent[0]}<mark className="pen claim">{headline.agent[1]}</mark>{headline.agent[2]}
        </span>
      </p>
    </div>
  );
}

export function Inspector({ active }: { active: ExampleKey }) {
  const example = examples[active];
  const { runId, sourceName, trace, claim, recordLines, headlineLine, claimPhrase, sourcePhrase } = example;
  const { earlier, final, evidence } = trace;
  const saved = savedReviews[active].response;
  const finding = saved.findings.find(({ itemId }) => itemId === claim.itemId);
  const verdict = reviewLabel(finding);
  const agentStatement = firstSentence(final.conclusion);
  const earlierStatement = firstSentence(earlier.conclusion);
  const kubernetes = active === "kubernetes";
  const reason = finding?.status === "verified" ? finding.reason : finding?.issue;
  const summary = reason && firstSentence(reason);
  const lines = evidence.source.lines;
  const cited = final.evidenceRefs.filter((ref) => ref.startsWith(evidence.source.id));
  const keyText = lines[headlineLine - 1].replace(/^\d+ /, "");

  return (
    <>
      {kubernetes && agentStatement.includes(claimPhrase) && keyText.includes(sourcePhrase) && (
        <Intro
          label={`${example.headline.record.join("")} ${example.headline.agent.join("")}`}
          head={<VerdictHead example={example} intro />}
          keyLine={headlineLine}
          scroll={lines.slice(Math.max(0, headlineLine - 72), headlineLine + 28)}
        />
      )}
      <div className="desk" data-tone={verdict.tone}>
        <div className="lamp" aria-hidden="true" />
        <header className="topbar">
          <div className="frame topbar-inner">
            <Link className="brand" href="/">
              <svg className="brand-mark" viewBox="0 0 28 28" aria-hidden="true">
                <path d="M4 8.5h12" />
                <rect x="3" y="15" width="22" height="7.5" rx="1.2" />
                <path className="brand-thread" d="M17.5 8.5c6.5 0 8 4 4.5 6.5" />
              </svg>
              TraceVerdict
            </Link>
            <nav aria-label="Saved runs">
              <Link href="/" aria-current={kubernetes ? "page" : undefined}>Kubernetes</Link>
              <Link href="/berkeley" aria-current={!kubernetes ? "page" : undefined}>Berkeley</Link>
            </nav>
            <a className="trace-link" href="#trace">Trace<ArrowDown aria-hidden="true" /></a>
          </div>
        </header>

        <main data-case={active} id="main">
          <section className="judgment" aria-labelledby="decision-heading">
            <div className="frame">
              <VerdictHead example={example} />
            </div>
            <div className="frame sheets">
              <figure className="sheet answer" data-land="answer">
                {!kubernetes && (
                  <div className="superseded">
                    <figcaption>Earlier answer <code>{earlier.id}</code> <span>before the agenda record</span></figcaption>
                    <blockquote data-testid="earlier-statement"><s>{earlierStatement}</s></blockquote>
                  </div>
                )}
                <figcaption>
                  {!kubernetes && <CornerDownRight className="revised" aria-hidden="true" />}
                  {kubernetes ? "Agent’s final answer" : "Revised final answer"} <code>{final.id}</code>
                </figcaption>
                <blockquote data-testid="agent-statement">
                  <Highlight text={agentStatement} phrase={claimPhrase} className="pen claim" chip="claim" />
                </blockquote>
                <p className="cites">Cites {cited.join(", ")}</p>
              </figure>
              <Thread />
              <figure className="sheet record" data-land="record">
                <figcaption>
                  {sourceName}, as fetched <code>{evidence.id}</code>
                  <span className="source-id">{evidence.source.id}</span>
                </figcaption>
                <p id={`hint-${runId}`} className="sr-only">Opens this line in the logged evidence.</p>
                <ol className="record-lines">
                  {recordLines.map((line, index) => {
                    const previous = recordLines[index - 1];
                    const skipped = previous ? line - previous - 1 : 0;
                    const key = line === headlineLine;
                    return (
                      <li key={line} data-key={key || undefined}>
                        {skipped > 0 && (
                          <p className="skipped">{skipped === 1 ? "1 line" : `${skipped} lines`} not shown</p>
                        )}
                        <RecordLine line={line} hint={`hint-${runId}`} data-land={key ? "line" : undefined}>
                          {key ? (
                            <>
                              <span className="ln">{lines[line - 1].split(" ")[0]}</span>{" "}
                              <span className="lt" data-testid="logged-statement">
                                <Highlight text={keyText} phrase={sourcePhrase} className="pen highlighter" />
                              </span>
                              <span className="open-hint" aria-hidden="true">Inspect<ArrowUpRight /></span>
                            </>
                          ) : <SourceLine line={lines[line - 1]} />}
                        </RecordLine>
                      </li>
                    );
                  })}
                </ol>
              </figure>
            </div>
            <div className="frame decision-row">
              <p className="judgment-reason">{summary}</p>
              <EvidenceDisclosure>
                <div className="evidence-body">
                  <h3>Logged evidence</h3>
                  <p className="source-links">
                    <PublicSource source={evidence.source} />
                    <a href={`#message-${evidence.id}`}>Full result in trace<ArrowUpRight aria-hidden="true" /></a>
                  </p>
                  {evidence.excerpts.map(({ first, last, label, text }) => (
                    <figure key={first}>
                      <figcaption>{label} <code>{evidence.id}</code> <span>Lines {first}–{last}</span></figcaption>
                      <pre data-testid={`evidence-${first}`} className="record-text">
                        {text.split("\n").map((row, index) => {
                          const line = first + index;
                          return (
                            <span key={line}>
                              {index > 0 && "\n"}
                              <span id={lineId(line)} tabIndex={-1} className="row" data-key={line === headlineLine || undefined}>
                                <SourceLine line={row} phrase={line === headlineLine ? sourcePhrase : undefined} />
                              </span>
                            </span>
                          );
                        })}
                      </pre>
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
          </section>
          <div className="file" data-land="file">
            <div className="frame lower">
              <ReviewPanel key={active} example={active} saved={saved} captureDate={capture.date} targetId={claim.itemId} />
              <Timeline trace={trace} />
            </div>
          </div>
        </main>
      </div>
    </>
  );
}

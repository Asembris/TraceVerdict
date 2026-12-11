import Link from "next/link";
import { examples } from "../examples";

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
  const { name, runId, topic, itemLabel, trace } = examples[active];
  const { task, earlier, final, evidence } = trace;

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
          <p className="metadata">Curated example <span aria-hidden="true">·</span> <code>{runId}</code></p>
          <h1>{name} <span>{topic}</span></h1>
        </div>

        <div className="case-layout">
          <div>
            <section className="task" aria-labelledby="task-heading">
              <div className="section-heading">
                <h2 id="task-heading">User task</h2>
                <code>{task.id}</code>
              </div>
              <blockquote>{task.text}</blockquote>
            </section>

            <section aria-labelledby="claim-heading">
              <h2 id="claim-heading">Final claim</h2>
              <details className="claim">
                <summary>
                  <span className="claim-heading">
                    <span>{itemLabel} <code>{final.id}</code></span>
                    <span className="summary-action">Inspect claim</span>
                  </span>
                  <span className="claim-quote" data-testid="final-quote">{final.conclusion}</span>
                </summary>
                <div className="claim-body">
                  <Citations refs={final.evidenceRefs} />

                  <details className="related">
                    <summary>Open earlier answer <code>{earlier.id}</code></summary>
                    <div className="related-body">
                      <blockquote data-testid="earlier-quote">{earlier.conclusion}</blockquote>
                      <Citations refs={earlier.evidenceRefs} />
                      <PublicSource source={task.source} />
                    </div>
                  </details>

                  <details className="related">
                    <summary>Open logged evidence <code>{evidence.id}</code></summary>
                    <div className="related-body">
                      <p className="source-links">
                        <PublicSource source={evidence.source} />
                        <a href={`#message-${evidence.id}`}>Full result in trace</a>
                      </p>
                      {evidence.excerpts.map(({ first, last, label, text }) => (
                        <figure key={first}>
                          <figcaption>{label} <span>Lines {first}–{last}</span></figcaption>
                          <pre data-testid={`evidence-${first}`}>{text}</pre>
                        </figure>
                      ))}
                    </div>
                  </details>
                </div>
              </details>
            </section>
          </div>

          <Timeline trace={trace} />
        </div>
      </main>
    </>
  );
}

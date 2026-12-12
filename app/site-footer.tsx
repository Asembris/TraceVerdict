import Link from "next/link";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { BrandMark } from "./brand";
import { BackToTop, Reveal } from "./footer-motion";
import type { CaseLink } from "./site-header";

type Provenance = { date: string; endpoint: string; commit: string; model: string };

const legend = [
  { mark: "highlight", term: "Highlighter", says: "What the logged source says" },
  { mark: "pen", term: "Red pen", says: "A claim the record contradicts" },
  { mark: "stet", term: "Green pen", says: "A claim the record supports" },
  { mark: "strike", term: "Graphite strike", says: "An answer the agent replaced" },
  { mark: "mono", term: "Numbered mono", says: "Verbatim from the log, line for line" },
];

// The closing plate: the desk returns under the file, with the key to its marks and where every
// saved verdict came from. A pen signs the wordmark as it comes into view.
export function SiteFooter({ cases, provenance }: { cases: (CaseLink & { run: string; topic: string })[]; provenance: Provenance }) {
  return (
    <Reveal>
      <div className="frame colophon-grid">
        <div className="colophon-col colophon-brand" style={{ "--c": 0 } as React.CSSProperties}>
          <p className="colophon-word"><BrandMark />TraceVerdict</p>
          <p className="colophon-pitch">Did the evidence justify the answer?</p>
          <p className="colophon-note">
            TraceVerdict checks each cited quote or field against the log. An “Insufficient evidence” verdict may have no citation.
          </p>
          <nav className="colophon-resources" aria-label="Repository resources">
            <a className="colophon-repo" href="https://github.com/Asembris/TraceVerdict/tree/main/examples/library-catalog">
              Independent catalog agent<ArrowUpRight aria-hidden="true" />
            </a>
            <p>One Open Library trace. Five fields verified in the hosted replay.</p>
            <a className="colophon-repo" href="https://github.com/Asembris/TraceVerdict/blob/main/evaluation/m4/report.md">
              M4 evaluation<ArrowUpRight aria-hidden="true" />
            </a>
            <p>Reproduce the four-run comparison offline with <code>node evaluation/m4/score.mjs</code>.</p>
          </nav>
        </div>
        <nav className="colophon-col" aria-label="Footer cases" style={{ "--c": 1 } as React.CSSProperties}>
          <p className="colophon-label">Cases</p>
          <ul className="colophon-cases">
            {cases.map(({ href, name, tone, verdict, run, topic }) => (
              <li key={href}>
                <Link href={href} data-tone={tone}>
                  <span className="case-run">{run}</span>
                  <span className="case-name">{name} <span>{topic}</span></span>
                  <span className="case-verdict">{verdict}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="colophon-col" style={{ "--c": 2 } as React.CSSProperties}>
          <p className="colophon-label">Reading the desk</p>
          <dl className="colophon-legend">
            {legend.map(({ mark, term, says }) => (
              <div key={mark}>
                <dt><span className="swatch" data-mark={mark} aria-hidden="true">{mark === "mono" ? "0343" : "Aa"}</span>{term}</dt>
                <dd>{says}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="colophon-col" style={{ "--c": 3 } as React.CSSProperties}>
          <p className="colophon-label">Saved provenance</p>
          <dl className="colophon-facts">
            <div><dt>Captured</dt><dd>{provenance.date}</dd></div>
            <div><dt>Endpoint</dt><dd><code>{provenance.endpoint}</code></dd></div>
            <div><dt>Reviewer</dt><dd><code>{provenance.model}</code></dd></div>
            <div><dt>Commit</dt><dd><code>{provenance.commit.slice(0, 7)}</code></dd></div>
          </dl>
          {/* Each case page carries its own trace, so this opens the run being viewed, with no sign-in. */}
          <a className="colophon-repo" href="#trace">
            View this run’s trace<ArrowUp aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="frame colophon-sign" aria-hidden="true">
        <p className="colophon-giant">Trace<span>Verdict</span></p>
        <svg className="colophon-thread" viewBox="0 0 1000 120" preserveAspectRatio="none">
          <path pathLength={1} d="M4 70 C 120 66, 230 96, 360 84 S 560 40, 640 58 S 760 112, 842 74 C 880 56, 914 52, 940 66" />
        </svg>
        <span className="thread-dot" />
      </div>
      <div className="frame colophon-base">
        <p>Only verified contradictions become alerts.</p>
        <BackToTop />
      </div>
    </Reveal>
  );
}

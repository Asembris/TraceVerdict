import { ArrowDown, ChevronDown, FileCheck2, FileLock2, FileSearch2 } from "lucide-react";
import type { PublicationDecision } from "../publication-gate";

const actions = {
  HOLD: { Icon: FileLock2, text: "Publication blocked" },
  HUMAN_REVIEW: { Icon: FileSearch2, text: "Publication paused" },
  ALLOW: { Icon: FileCheck2, text: "Ready to publish" },
};

export function GateLink({ decision }: Pick<PublicationDecision, "decision">) {
  const { Icon, text } = actions[decision];
  return (
    <a className="gate-link" href="#publication" data-decision={decision}>
      <Icon aria-hidden="true" /><strong>{decision}</strong> {text}
      <span>Demo policy <ArrowDown aria-hidden="true" /></span>
    </a>
  );
}

export function GateNote({ gate, source }: { gate: PublicationDecision; source: "saved" | "fresh" }) {
  const { Icon, text } = actions[gate.decision];
  return (
    <aside className="gate-note" data-decision={gate.decision} aria-label="Publication gate">
      <div aria-live="polite" aria-atomic="true">
        <h3><Icon aria-hidden="true" /><strong>{gate.decision}</strong> {text}</h3>
        <p><b>{source === "saved" ? "Saved review" : "Fresh review"}</b> · {gate.reason}</p>
      </div>
      <div className="gate-policy">
        <p className="metadata">Demo only. This page publishes nothing.</p>
        <details>
          <summary>How the gate works <ChevronDown aria-hidden="true" /></summary>
          <p>One verified contradiction blocks the answer. Publication requires at least one change and verified support for every change. Anything else needs human review.</p>
          <p>Run <code>npm run demo:gate</code> locally to see which answer gets written to a file.</p>
        </details>
      </div>
    </aside>
  );
}

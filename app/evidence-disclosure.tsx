"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { lineId } from "./line-id";

export function EvidenceDisclosure({ children }: { children: ReactNode }) {
  return (
    <details
      className="inspect-evidence"
      id="evidence"
      onToggle={({ currentTarget }) => {
        if (!currentTarget.open) return;
        const jump = currentTarget.dataset.jump;
        delete currentTarget.dataset.jump;
        const line = jump && document.getElementById(lineId(Number(jump)));
        if (line) {
          const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
          line.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
          line.focus({ preventScroll: true });
          line.classList.remove("found");
          void line.offsetWidth;
          line.classList.add("found");
        } else if (currentTarget.getBoundingClientRect().top > window.innerHeight * 0.4) {
          currentTarget.scrollIntoView({ block: "start" });
        }
      }}
    >
      <summary>Inspect evidence<ChevronDown aria-hidden="true" /></summary>
      {children}
    </details>
  );
}

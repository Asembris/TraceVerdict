"use client";

import type { ReactNode } from "react";
import { ChevronDown, ScanSearch } from "lucide-react";

export function EvidenceDisclosure({ children }: { children: ReactNode }) {
  return (
    <details
      className="inspect-evidence"
      id="evidence"
      onToggle={({ currentTarget }) => {
        if (currentTarget.open && currentTarget.getBoundingClientRect().top > window.innerHeight * 0.4) {
          currentTarget.scrollIntoView({ block: "start" });
        }
      }}
    >
      <summary><ScanSearch />Inspect evidence<ChevronDown /></summary>
      {children}
    </details>
  );
}

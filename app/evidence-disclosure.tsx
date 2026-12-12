"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { lineId } from "./line-id";

export const openLineEvent = "traceverdict:open-line";

// A button in the verdict row and a full-width panel beneath it. Record lines on the desk open the
// panel on their own line; the button opens it at the top.
export function EvidenceDisclosure({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState<{ line: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const listener = (event: Event) => {
      setOpen(true);
      setJump({ line: (event as CustomEvent<number>).detail });
    };
    window.addEventListener(openLineEvent, listener);
    return () => window.removeEventListener(openLineEvent, listener);
  }, []);

  useEffect(() => {
    if (!open || !panel.current) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const line = jump && document.getElementById(lineId(jump.line));
    if (line) {
      line.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      line.focus({ preventScroll: true });
      line.classList.remove("found");
      void line.offsetWidth;
      line.classList.add("found");
    } else if (panel.current.getBoundingClientRect().top > window.innerHeight * .7) {
      toggle.current?.scrollIntoView({ block: "start" });
    }
  }, [open, jump]);

  return (
    <>
      <button
        ref={toggle}
        type="button"
        className="inspect-evidence"
        aria-expanded={open}
        aria-controls="evidence"
        onClick={() => { setJump(null); setOpen(!open); }}
      >
        Inspect evidence<ChevronDown aria-hidden="true" />
      </button>
      <div ref={panel} id="evidence" className="evidence-panel" hidden={!open}>{children}</div>
    </>
  );
}

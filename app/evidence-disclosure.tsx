"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { lineId } from "./line-id";
import { animateHeight, calm, keepInView, revealContent } from "./motion";

export const openLineEvent = "traceverdict:open-line";

// A button in the verdict row and a full-width panel beneath it. Record lines on the desk open the
// panel on their own line; the button opens it at the top. Both ways, the panel unfolds rather than appears.
export function EvidenceDisclosure({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState<{ line: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const shown = useRef(false);

  useEffect(() => {
    const listener = (event: Event) => {
      setOpen(true);
      setJump({ line: (event as CustomEvent<number>).detail });
    };
    window.addEventListener(openLineEvent, listener);
    return () => window.removeEventListener(openLineEvent, listener);
  }, []);

  useEffect(() => {
    const element = panel.current!;
    if (open !== shown.current) {
      // Start from what is on screen: mid-close the panel is still visible at some height, and a
      // reopen must continue from there rather than from zero. Only a hidden panel starts at 0.
      const from = element.hidden ? 0 : element.getBoundingClientRect().height;
      shown.current = open;
      if (open) {
        element.hidden = false;
        revealContent([...element.children], true);
        animateHeight(element, from, element.scrollHeight, true);
      } else {
        revealContent([...element.children], false);
        animateHeight(element, from, 0, false, () => { if (!shown.current) element.hidden = true; });
      }
    }
    if (!open) return;
    const line = jump && document.getElementById(lineId(jump.line));
    if (line) {
      line.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      line.focus({ preventScroll: true });
      line.classList.remove("found");
      void line.offsetWidth;
      line.classList.add("found");
    } else {
      keepInView(element);
    }
  }, [open, jump]);

  return (
    <>
      <button
        type="button"
        className="inspect-evidence"
        aria-expanded={open}
        aria-controls="evidence"
        onClick={() => { setJump(null); setOpen(!open); }}
      >
        Inspect evidence<ChevronDown aria-hidden="true" />
      </button>
      <div ref={panel} id="evidence" className="evidence-panel" hidden>{children}</div>
    </>
  );
}

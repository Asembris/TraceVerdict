"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp } from "lucide-react";

// Marks the footer as seen once most of it is on screen, which starts its one-time choreography.
export function Reveal({ children }: { children: ReactNode }) {
  const footer = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = footer.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { rootMargin: "0px 0px -18% 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <footer ref={footer} className="colophon" data-seen={seen || undefined}>{children}</footer>;
}

export function BackToTop() {
  return (
    <button
      type="button"
      className="to-top"
      onClick={() => {
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
        document.getElementById("main")?.focus({ preventScroll: true });
      }}
    >
      <ArrowUp aria-hidden="true" />Back to the verdict
    </button>
  );
}

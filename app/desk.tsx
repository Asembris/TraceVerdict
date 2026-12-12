"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pathData, threadPath, type Box } from "./thread-path";

// Open the evidence drawer on one logged line. The drawer handles the scroll once it has opened.
export function openLine(line: number) {
  const drawer = document.getElementById("evidence");
  if (!(drawer instanceof HTMLDetailsElement)) return;
  drawer.dataset.jump = String(line);
  if (drawer.open) drawer.dispatchEvent(new Event("toggle"));
  else drawer.open = true;
}

export function RecordLine({ line, hint, children, ...rest }: {
  line: number;
  hint: string;
  children: ReactNode;
  "data-land"?: string;
}) {
  return (
    <button type="button" className="record-line" onClick={() => openLine(line)} aria-describedby={hint} {...rest}>
      {children}
    </button>
  );
}

function box(element: Element, origin: DOMRect): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top };
}

export function measureThread(root: Element, origin: DOMRect) {
  const parts = ["answer", "claim", "record", "line"].map((name) => root.querySelector(`[data-land="${name}"]`));
  if (parts.some((part) => !part)) return undefined;
  const [answer, claim, record, line] = parts.map((part) => box(part!, origin));
  return threadPath(answer, claim, record, line, document.documentElement.clientWidth - origin.left);
}

// Draw the thread between the claim and its record line, and keep it attached through reflow.
export function Thread() {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  useEffect(() => {
    const canvas = svg.current!;
    const sheets = canvas.parentElement!;
    const draw = () => {
      const points = measureThread(sheets, sheets.getBoundingClientRect());
      if (!points) return;
      path.current!.setAttribute("d", pathData(points));
      canvas.dataset.ready = "true";
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(sheets);
    for (const sheet of sheets.querySelectorAll("[data-land]")) observer.observe(sheet);
    document.fonts?.ready.then(draw);
    window.addEventListener("resize", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, []);
  return (
    <svg ref={svg} className="thread" aria-hidden="true">
      <path ref={path} pathLength={1} />
    </svg>
  );
}

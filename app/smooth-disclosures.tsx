"use client";

import { useEffect } from "react";
import { animateHeight, keepInView, revealContent } from "./motion";

function closedHeight(details: HTMLDetailsElement, summary: HTMLElement) {
  const style = getComputedStyle(details);
  const edges = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"] as const;
  return summary.offsetHeight + edges.reduce((sum, edge) => sum + (parseFloat(style[edge]) || 0), 0);
}

export function toggleDetails(details: HTMLDetailsElement, open: boolean) {
  const summary = details.querySelector<HTMLElement>(":scope > summary");
  if (!summary) return;
  const content = [...details.children].filter((child) => child !== summary);
  const from = details.getBoundingClientRect().height;
  details.dataset.state = open ? "opening" : "closing";
  if (open) {
    details.open = true;
    const style = getComputedStyle(details);
    const full = details.scrollHeight + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    revealContent(content, true);
    animateHeight(details, from, full, true, () => { delete details.dataset.state; });
    keepInView(details);
  } else {
    revealContent(content, false);
    animateHeight(details, from, closedHeight(details, summary), false, () => {
      details.open = false;
      delete details.dataset.state;
    });
  }
}

// Every <details> on the page opens and closes on one easing, can be reversed mid-way, and opens
// itself when a link targets it. Without motion, the browser's own toggle is left alone.
export function SmoothDisclosures() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const summary = (event.target as Element | null)?.closest?.("summary");
      const details = summary?.parentElement;
      if (!(details instanceof HTMLDetailsElement) || details.querySelector(":scope > summary") !== summary) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const opening = !details.open || details.dataset.state === "closing";
      toggleDetails(details, opening);
    };
    const openTarget = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (target instanceof HTMLDetailsElement && !target.open) toggleDetails(target, true);
    };
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", openTarget);
    openTarget();
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", openTarget);
    };
  }, []);
  return null;
}

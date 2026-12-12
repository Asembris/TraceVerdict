"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SkipForward } from "lucide-react";
import type { LandingTargets } from "./landing";
import "./intro.css";

const duration = 4000;
const sessionKey = "traceverdict:intro";
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const easeOut = (x: number) => 1 - (1 - x) ** 3;

type IntroProps = {
  label: string;
  head: ReactNode;
  keyLine: number;
  scroll: string[];
};

// Four seconds, once per tab session: the camera reads down the fetched record, the answer lands on it,
// and every piece settles exactly where the page keeps it, so the last frame is the working interface.
export function Intro({ label, head, keyLine, scroll }: IntroProps) {
  const overlay = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || location.hash || window.scrollY > 0) return;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
    } catch {
      return;
    }
    const dialog = overlay.current!;
    const canvas = paper.current!;
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
    if (!context) return;
    const page = document.querySelector("main");
    const find = (name: string) => page?.querySelector(`[data-land="${name}"]`);
    const targets = { answer: find("answer"), claim: find("claim"), record: find("record"), line: find("line") };
    const pageHead = find("head");
    if (!pageHead || Object.values(targets).some((target) => !target)) return;

    let ended = false;
    let scene: { render(t: number): void; dispose(): void } | undefined;
    let frame = 0;
    const listeners = new AbortController();
    const { signal } = listeners;
    const deadline = window.setTimeout(finish, duration + 1500);
    function finish() {
      if (ended) return;
      ended = true;
      listeners.abort();
      window.clearTimeout(deadline);
      cancelAnimationFrame(frame);
      if (dialog.open) dialog.close();
      scene?.dispose();
    }

    function place() {
      const head = pageHead!.getBoundingClientRect();
      Object.assign(caption.current!.style, { left: `${head.left}px`, top: `${head.top}px`, width: `${head.width}px` });
      const fileTop = find("file")?.getBoundingClientRect().top ?? window.innerHeight;
      file.current!.style.top = `${fileTop}px`;
    }

    // Wait one microtask so a discarded development mount never consumes the session.
    queueMicrotask(async () => {
      if (ended) return;
      try {
        sessionStorage.setItem(sessionKey, "seen");
        dialog.showModal();
        place();
        const opened = performance.now();
        dialog.addEventListener("close", finish, { signal });
        motion.addEventListener("change", finish, { signal });
        canvas.addEventListener("webglcontextlost", finish, { signal });
        document.addEventListener("visibilitychange", finish, { signal });
        window.addEventListener("resize", finish, { signal });
        const [module] = await Promise.all([
          import("./landing"),
          document.fonts.load('600 32px "Archivo Variable"'),
          document.fonts.load('400 14px "IBM Plex Mono"'),
          document.fonts.load('500 14px "IBM Plex Mono"'),
        ]);
        await document.fonts.ready;
        if (ended) return;
        if (performance.now() - opened > 1400) return finish();
        place();
        const firstSentence = pageHead!.querySelector('[data-phrase="record"]')!.getBoundingClientRect().bottom;
        scene = module.createLanding(canvas, context, targets as LandingTargets, { lines: scroll, keyLine }, firstSentence);
        const words = caption.current!;
        const record = words.querySelector<HTMLElement>('[data-phrase="record"]')!;
        const agent = words.querySelector<HTMLElement>('[data-phrase="agent"]')!;
        const stamp = words.querySelector<HTMLElement>(".stamp")!;
        const start = performance.now();
        const draw = (now: number) => {
          const t = now - start;
          if (t >= duration) return finish();
          scene?.render(t);
          const said = easeOut(span(t, 1100, 1450));
          record.style.opacity = String(said);
          record.style.translate = `0 ${(1 - said) * .3}em`;
          record.style.setProperty("--draw", String(easeOut(span(t, 1200, 1600))));
          const answered = easeOut(span(t, 2200, 2550));
          agent.style.opacity = String(answered);
          agent.style.translate = `0 ${(1 - answered) * .3}em`;
          agent.style.setProperty("--draw", String(easeOut(span(t, 2350, 2700))));
          const stamped = span(t, 2800, 3000);
          stamp.style.opacity = String(stamped);
          stamp.style.scale = String(1.28 - .28 * easeOut(stamped));
          dialog.style.opacity = String(1 - span(t, 3450, 3950));
          frame = requestAnimationFrame(draw);
        };
        scene.render(0);
        dialog.dataset.ready = "true";
        frame = requestAnimationFrame(draw);
      } catch {
        finish();
      }
    });
    return finish;
  }, [keyLine, scroll]);

  return (
    <dialog ref={overlay} className="intro" aria-label={label}>
      <div className="lamp" aria-hidden="true" />
      <div className="intro-file" ref={file} aria-hidden="true" />
      <canvas ref={paper} aria-hidden="true" />
      <div className="intro-caption" ref={caption}>{head}</div>
      <div className="topbar intro-bar">
        <div className="frame topbar-inner">
          <span className="brand" aria-hidden="true">
            <svg className="brand-mark" viewBox="0 0 28 28">
              <path d="M4 8.5h12" />
              <rect x="3" y="15" width="22" height="7.5" rx="1.2" />
              <path className="brand-thread" d="M17.5 8.5c6.5 0 8 4 4.5 6.5" />
            </svg>
            TraceVerdict
          </span>
          <button type="button" onClick={() => overlay.current?.close()}>Skip intro<SkipForward aria-hidden="true" /></button>
        </div>
      </div>
    </dialog>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { SkipForward } from "lucide-react";
import "./intro.css";

const duration = 4000;
const sessionKey = "traceverdict:intro";

type IntroProps = {
  claim: string;
  source: string;
  claimId: string;
  sourceId: string;
  item: string;
};

export function Intro({ claim, source, claimId, sourceId, item }: IntroProps) {
  const overlay = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);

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
    const context = canvas.getContext("webgl2", { alpha: true, powerPreference: "low-power" });
    if (!context) return;

    let ended = false;
    let scene: ReturnType<typeof import("./ink-reveal").createReveal> | undefined;
    let frame = 0;
    const deadline = window.setTimeout(finish, duration);
    const listeners = new AbortController();
    const { signal } = listeners;
    function finish() {
      if (ended) return;
      ended = true;
      listeners.abort();
      window.clearTimeout(deadline);
      cancelAnimationFrame(frame);
      dialog.close();
      scene?.dispose();
    }

    // Wait one microtask so a discarded development mount never consumes the session.
    queueMicrotask(async () => {
      if (ended) return;
      try {
        sessionStorage.setItem(sessionKey, "seen");
        dialog.showModal();
        const start = performance.now();
        dialog.addEventListener("close", finish, { signal });
        motion.addEventListener("change", finish, { signal });
        canvas.addEventListener("webglcontextlost", finish, { signal });
        document.addEventListener("visibilitychange", finish, { signal });
        const [module] = await Promise.all([
          import("./ink-reveal"),
          document.fonts.load('560 100px "Source Serif 4 Variable"'),
        ]);
        if (ended) return;
        if (performance.now() - start > 1300) return finish();
        scene = module.createReveal(canvas, context, claim, source);
        scene.render(performance.now() - start);
        dialog.dataset.ready = "true";
        const draw = (now: number) => {
          const elapsed = now - start;
          if (elapsed >= duration) return finish();
          scene?.render(elapsed);
          frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
      } catch {
        finish();
      }
    });
    return finish;
  }, [claim, source]);

  return (
    <dialog ref={overlay} className="intro" aria-label={`Kubernetes. The agent claimed ${claim}. The release says ${source}.`}>
      <div className="intro-land" aria-hidden="true">
        <div className="sun" />
        <div className="far" />
        <div className="near" />
      </div>
      <div className="intro-bar frame">
        <span className="brand"><span className="brand-mark" />TraceVerdict</span>
        <button type="button" onClick={() => overlay.current?.close()}>Skip intro<SkipForward /></button>
      </div>
      <div className="intro-scene" aria-hidden="true">
        <p className="intro-case">Kubernetes <span>/</span> {item}</p>
        <span className="intro-print">{claim}</span>
        <canvas ref={paper} />
        <div className="strike" />
        <p className="intro-caption claim">Agent’s final answer <code>{claimId}</code></p>
        <p className="intro-caption source">Logged source <code>{sourceId}</code></p>
      </div>
    </dialog>
  );
}

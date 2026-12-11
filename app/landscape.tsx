"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";

const pauseKey = "traceverdict:landscape-paused";

export function Landscape() {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    try {
      setPaused(sessionStorage.getItem(pauseKey) === "true");
    } catch {
      // The control still works when browser storage is disabled.
    }
  }, []);

  function toggle() {
    setPaused(!paused);
    try {
      sessionStorage.setItem(pauseKey, String(!paused));
    } catch {
      // Keep the preference local to this page.
    }
  }

  const label = paused ? "Resume landscape animation" : "Pause landscape animation";
  return (
    <>
      <div className="landscape" aria-hidden="true" data-paused={paused}>
        <div className="print">
          <div className="sun" />
          <div className="peaks"><div className="mist" /></div>
          <div className="flock"><i /><i /><i /><i /><i /></div>
        </div>
      </div>
      <button type="button" className="motion-toggle" onClick={toggle} title={label} aria-label={label}>
        {paused ? <Play /> : <Pause />}
      </button>
    </>
  );
}

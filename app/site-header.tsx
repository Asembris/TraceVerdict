"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { BrandMark, BrandWord } from "./brand";

export type CaseLink = { href: string; name: string; tone: string; verdict: string };

const useIsomorphicLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

// A fixed glass bar: it clears the desk at the top, glazes once the page moves, steps aside while you
// read downward and returns the moment you scroll back. The paper pill slides between cases.
export function SiteHeader({ cases }: { cases: CaseLink[] }) {
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const active = cases.findIndex(({ href }) => href === pathname);

  useIsomorphicLayout(() => {
    const place = () => {
      const link = nav.current?.querySelectorAll<HTMLElement>("a")[active];
      if (!link) return setPill(null);
      setPill({ left: link.offsetLeft, width: link.offsetWidth });
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active]);

  useEffect(() => {
    const header = bar.current!;
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      header.style.setProperty("--progress", String(room > 0 ? Math.min(1, y / room) : 0));
      header.toggleAttribute("data-glazed", y > 8);
      const down = y > last + 4, up = y < last - 4;
      if (down && y > window.innerHeight * .6 && !header.contains(document.activeElement)) header.setAttribute("data-away", "");
      if (up || y < 80) header.removeAttribute("data-away");
      if (down || up) last = y;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    header.addEventListener("focusin", () => header.removeAttribute("data-away"));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <header ref={bar} className="topbar site-bar">
      <div className="frame topbar-inner">
        <Link className="brand" href="/">
          <BrandMark />
          <BrandWord />
        </Link>
        <nav ref={nav} aria-label="Saved runs" data-ready={pill ? "" : undefined}>
          {pill && <span className="nav-pill" aria-hidden="true" style={{ translate: `${pill.left}px 0`, width: pill.width }} />}
          {cases.map(({ href, name, tone, verdict }) => (
            <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined} data-tone={tone} title={verdict}>
              <span className="nav-dot" aria-hidden="true" />
              {name}
            </Link>
          ))}
        </nav>
        <a className="trace-link" href="#trace">
          <span>Trace</span>
          <ArrowDown aria-hidden="true" />
        </a>
      </div>
      <span className="read-thread" aria-hidden="true" />
    </header>
  );
}

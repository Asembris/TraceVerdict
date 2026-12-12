// The mark: a logged line, a highlighted line, and the reviewer's thread between them.
export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 28 28" aria-hidden="true">
      <path className="brand-line" d="M4 8.5h11.5" />
      <rect className="brand-highlight" x="3" y="15.5" width="22" height="7" rx="1.4" />
      <path className="brand-thread" pathLength={1} d="M17.5 8.5c6.5 0 8 4 4.5 6.5" />
    </svg>
  );
}

export function BrandWord() {
  return <span className="brand-word">Trace<b>Verdict</b></span>;
}

// One curve for every disclosure: quick to leave, long soft landing, no overshoot on layout.
export const easeOutQuint = "cubic-bezier(.22, 1, .36, 1)";
export const easeInOut = "cubic-bezier(.65, 0, .35, 1)";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const running = new WeakMap<Element, Animation[]>();

// Duration grows with distance, within limits, so short and tall panels feel equally weighted.
export function travel(distance: number, opening: boolean) {
  const base = opening ? 300 : 240;
  return Math.round(Math.min(opening ? 560 : 420, base + Math.abs(distance) * (opening ? .32 : .22)));
}

// Animate an element between two heights. Read `from` before changing the element, so a call made
// mid-animation starts exactly where the last one was and takes over smoothly.
export function animateHeight(element: HTMLElement, from: number, to: number, opening: boolean, onDone?: () => void) {
  for (const animation of running.get(element) ?? []) animation.cancel();
  if (calm() || Math.abs(to - from) < 1) {
    running.delete(element);
    onDone?.();
    return;
  }
  const duration = travel(to - from, opening);
  const height = element.animate(
    { height: [`${from}px`, `${to}px`], overflow: ["clip", "clip"] },
    { duration, easing: opening ? easeOutQuint : easeInOut },
  );
  const animations = [height];
  running.set(element, animations);
  height.onfinish = () => {
    if (running.get(element) !== animations) return;
    running.delete(element);
    onDone?.();
  };
  return height;
}

// Lift content in as its container opens; it settles a beat after the height does.
export function revealContent(elements: Element[], opening: boolean) {
  if (calm()) return;
  elements.forEach((element, index) => {
    element.animate(
      opening
        ? [{ opacity: 0, translate: "0 -6px" }, { opacity: 1, translate: "0 0" }]
        : [{ opacity: 1 }, { opacity: 0 }],
      { duration: opening ? 360 : 160, delay: opening ? 40 + index * 30 : 0, easing: easeOutQuint, fill: "backwards" },
    );
  });
}

// After opening, bring a panel into view only if most of it would otherwise sit below the fold.
export function keepInView(element: HTMLElement, header = 72) {
  requestAnimationFrame(() => {
    const box = element.getBoundingClientRect();
    const below = box.bottom - window.innerHeight;
    if (below <= 0) return;
    const shift = Math.min(below + 24, box.top - header - 12);
    if (shift > 40) window.scrollBy({ top: shift, behavior: calm() ? "auto" : "smooth" });
  });
}

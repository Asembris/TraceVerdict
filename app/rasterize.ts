// Paint a laid-out element into a canvas from its live boxes and text runs, so a WebGL plane
// textured with it lands on the page looking like the element itself.

const transparent = (color: string) => color === "transparent" || /rgba\(.*,\s*0\)$/.test(color);

function stretch(value: string) {
  const percent = parseFloat(value);
  if (!Number.isFinite(percent)) return "normal";
  const steps: [number, CanvasFontStretch][] = [
    [62.5, "extra-condensed"], [75, "condensed"], [87.5, "semi-condensed"], [100, "normal"],
    [112.5, "semi-expanded"], [125, "expanded"],
  ];
  return steps.reduce((best, step) => Math.abs(step[0] - percent) < Math.abs(best[0] - percent) ? step : best)[1];
}

function radius(style: CSSStyleDeclaration, width: number, height: number) {
  return Math.min(parseFloat(style.borderTopLeftRadius) || 0, width / 2, height / 2);
}

export function rasterize(element: Element, scale: number, skip: (element: Element) => boolean = () => false) {
  const frame = element.getBoundingClientRect();
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(frame.width * scale));
  canvas.height = Math.max(1, Math.round(frame.height * scale));
  const context = canvas.getContext("2d")!;
  context.scale(scale, scale);
  context.textBaseline = "alphabetic";

  const walk = (node: Node) => {
    if (node instanceof Element) {
      if (node !== element && skip(node)) return;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return;
      if (node instanceof SVGElement || node.classList.contains("sr-only")) return;
      for (const box of node.getClientRects()) {
        const x = box.left - frame.left, y = box.top - frame.top;
        const round = radius(style, box.width, box.height);
        if (!transparent(style.backgroundColor)) {
          context.fillStyle = style.backgroundColor;
          context.beginPath();
          context.roundRect(x, y, box.width, box.height, round);
          context.fill();
        }
        const edges = [
          ["Top", x, y, x + box.width, y], ["Right", x + box.width, y, x + box.width, y + box.height],
          ["Bottom", x, y + box.height, x + box.width, y + box.height], ["Left", x, y, x, y + box.height],
        ] as const;
        const widths = edges.map(([side]) => parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0);
        if (widths.every((width) => width > 0 && width === widths[0]) && style.borderTopStyle !== "none") {
          context.strokeStyle = style.borderTopColor;
          context.lineWidth = widths[0];
          context.beginPath();
          context.roundRect(x + widths[0] / 2, y + widths[0] / 2, box.width - widths[0], box.height - widths[0], round);
          context.stroke();
        } else {
          edges.forEach(([side, x1, y1, x2, y2], index) => {
            if (!widths[index] || style.getPropertyValue(`border-${side.toLowerCase()}-style`) === "none") return;
            context.strokeStyle = style.getPropertyValue(`border-${side.toLowerCase()}-color`);
            context.lineWidth = widths[index];
            const inset = (side === "Top" || side === "Left" ? 1 : -1) * widths[index] / 2;
            const horizontal = side === "Top" || side === "Bottom";
            context.beginPath();
            context.moveTo(x1 + (horizontal ? 0 : inset), y1 + (horizontal ? inset : 0));
            context.lineTo(x2 + (horizontal ? 0 : inset), y2 + (horizontal ? inset : 0));
            context.stroke();
          });
        }
      }
      for (const child of node.childNodes) walk(child);
      return;
    }
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return;
    const parent = node.parentElement!;
    const style = getComputedStyle(parent);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.fontStretch = stretch(style.fontStretch);
    context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    context.fillStyle = style.color;
    const metrics = context.measureText("Hg");
    const ascent = metrics.fontBoundingBoxAscent, descent = metrics.fontBoundingBoxDescent;
    const strike = style.textDecorationLine.includes("line-through");

    // Group characters into runs that share a line box, then draw each run in one call.
    const text = node.textContent;
    const range = document.createRange();
    let run = "", runLeft = 0, runTop = 0, runHeight = 0, runRight = 0;
    const flush = () => {
      if (!run.trim()) return;
      const baseline = runTop - frame.top + runHeight * ascent / (ascent + descent);
      context.fillText(run, runLeft - frame.left, baseline);
      if (strike) {
        context.fillRect(runLeft - frame.left, baseline - ascent * 0.32, runRight - runLeft, Math.max(1, parseFloat(style.fontSize) * 0.07));
      }
    };
    for (let index = 0; index < text.length; index++) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const box = [...range.getClientRects()].find((rect) => rect.width > 0) ?? range.getBoundingClientRect();
      if (!box.height) continue;
      if (run && Math.abs(box.top - runTop) > box.height / 2) {
        flush();
        run = "";
      }
      if (!run) {
        if (text[index] === " ") continue;
        runLeft = box.left;
        runTop = box.top;
        runHeight = box.height;
      }
      run += text[index];
      runRight = box.right;
    }
    flush();
  };
  walk(element);
  return { canvas, rect: frame };
}

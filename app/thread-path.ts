export type Box = { left: number; top: number; right: number; bottom: number };
export type Point = [number, number];

// The reviewer's thread joins the claim's sheet edge to the record line's sheet edge, in the gutter
// between sheets, so it never crosses quoted text. The intro lands its ribbon on these same points.
// `limit` is the right edge of the viewport, in the same frame as the boxes.
export function threadPath(answer: Box, claim: Box, record: Box, line: Box, limit: number): [Point, Point, Point, Point] {
  const from = (claim.top + claim.bottom) / 2;
  const to = (line.top + line.bottom) / 2;
  if (record.left >= answer.right - 1) {
    const reach = (record.left - answer.right) * 0.55;
    return [[answer.right, from], [answer.right + reach, from], [record.left - reach, to], [record.left, to]];
  }
  // Stacked sheets: loop out through the right-hand gutter like a margin bracket.
  const edge = Math.max(answer.right, record.right);
  const room = limit - edge;
  const reach = Math.max(10, Math.min(30, (room - 5) * 1.3));
  return [[answer.right, from], [edge + reach, from], [edge + reach, to], [record.right, to]];
}

export function bezier([p0, p1, p2, p3]: Point[], t: number): Point {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

export function pathData(points: Point[]) {
  const [p0, p1, p2, p3] = points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`);
  return `M${p0}C${p1} ${p2} ${p3}`;
}

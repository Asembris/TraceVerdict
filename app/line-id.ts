export function lineId(line: number) {
  return `evidence-line-${String(line).padStart(4, "0")}`;
}

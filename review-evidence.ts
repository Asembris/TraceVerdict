import { isRecord, isSafeJsonNumber } from "./review-trace.ts";

type Scalar = string | number | boolean | null;
export type Evidence =
  | { messageId: string; quote: string }
  | { messageId: string; path: string; value: Scalar };

export function shortText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function isScalar(value: unknown): value is Scalar {
  return value === null || typeof value === "string" || typeof value === "boolean" ||
    (typeof value === "number" && isSafeJsonNumber(value));
}

export function readEvidence(ref: unknown): Evidence | undefined {
  if (!isRecord(ref) || !shortText(ref.messageId, 128)) return undefined;
  const { messageId, quote, path, value } = ref;
  if (Object.hasOwn(ref, "quote")) {
    if (shortText(quote, 600) && !Object.hasOwn(ref, "path") && !Object.hasOwn(ref, "value")) {
      return { messageId, quote };
    }
  } else if (typeof path === "string" && path.length <= 1024 && isScalar(value)) {
    return { messageId, path, value };
  }
}

function visibleQuote(content: unknown, quote: string): boolean {
  if (typeof content === "string") return content.includes(quote);
  if (Array.isArray(content)) return content.some((part) => visibleQuote(part, quote));
  return isRecord(content) && Object.values(content).some((part) => visibleQuote(part, quote));
}

function pointerValue(content: unknown, path: string): unknown {
  if (path === "") return content;
  if (!path.startsWith("/")) return undefined;
  for (const token of path.slice(1).split("/")) {
    if (/~(?![01])/.test(token)) return undefined;
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (Array.isArray(content)) {
      if (!/^(0|[1-9][0-9]*)$/.test(key) || !Object.hasOwn(content, key)) return undefined;
      content = content[Number(key)];
    } else if (isRecord(content) && Object.hasOwn(content, key)) {
      content = content[key];
    } else {
      return undefined;
    }
  }
  return content;
}

export function matchesEvidence(content: unknown, evidence: Evidence): boolean {
  return "quote" in evidence
    ? visibleQuote(content, evidence.quote)
    : isScalar(evidence.value) && pointerValue(content, evidence.path) === evidence.value;
}

type Role = "system" | "developer" | "user" | "assistant" | "tool";
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type ReviewMessage = { message_id: string; role: Role; content: Json };

export class InvalidTrace extends Error {}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const roles: readonly Role[] = ["system", "developer", "user", "assistant", "tool"];
const maxMessages = 128;
const maxFindings = 24;

export function isSafeJsonNumber(value: number) {
  return Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value));
}

function parseContainer(text: string): unknown {
  const fenced = /^\s*```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i.exec(text);
  const candidate = (fenced?.[1] ?? text).trim();
  if (!candidate.startsWith("{") && !candidate.startsWith("[")) return undefined;
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}

export function decodeContent(value: unknown, depth = 0, unpack = true): Json {
  if (depth > 20) throw new InvalidTrace("Message content is nested too deeply.");
  if (typeof value === "string" && unpack) {
    const parsed = parseContainer(value);
    if (parsed !== undefined) return decodeContent(parsed, depth + 1, false);

    // Some captures append a serialized source record after the task text.
    const separator = /\r?\n\r?\n(?=\s*\{)/.exec(value);
    if (separator) {
      const suffix = parseContainer(value.slice(separator.index + separator[0].length));
      if (suffix !== undefined) return [value.slice(0, separator.index), decodeContent(suffix, depth + 1, false)];
    }
  }
  if (typeof value === "number" && !isSafeJsonNumber(value)) {
    throw new InvalidTrace("Use finite numbers and safe integers. Send large identifiers as strings.");
  }

  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  if (Array.isArray(value)) return value.map((part) => decodeContent(part, depth + 1, false));
  if (isRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, part]) => [
      key, decodeContent(part, depth + 1, key === "output" || key === "arguments"),
    ]));
  }
  throw new InvalidTrace("Message content must be JSON text, an object, or an array.");
}

type Finding = { conclusion: string; recommendedAction: string };
type Field = "added" | "removed" | "conclusion" | "recommendedAction";

export type BaselineChange = {
  itemId: string;
  fields: Field[];
  before: Finding | null;
  after: Finding | null;
};

type Baseline = {
  earlierMessageId: string;
  finalMessageId: string;
  changes: BaselineChange[];
};

const currencyCodes = new Set(Intl.supportedValuesOf("currency"));

function startsWithQuantity(text: string) {
  const match = /^[+−-]?(?:\p{Sc}\s*|([A-Z]{3})\s+)?\.?\p{N}/u.exec(text);
  // Keep ordinary Markdown list items like "- API 50" out of the currency case.
  return match !== null && (!match[1] || currencyCodes.has(match[1]));
}

function formatForComparison(text: string) {
  return text
    .replace(/(\*\*|`+)(\S(?:.*?\S)?)\1/g, "$2")
    .replace(/(?<!\w)\*(\S(?:.*?\S)?)\*(?!\w)/g, "$1")
    .replace(/(?<!\w)(__?)(?!_)(\S(?:.*?\S)?)(?<!_)\1(?!\w)/g, (wrapped, _marker, text) =>
      // An underscore-wrapped token can itself be a code identifier.
      /^\p{ID_Continue}+$/u.test(text) ? wrapped : text,
    )
    // A sign or comparison before a number can change the claim, even at a line break.
    .replace(/^[ \t]*(#{1,6}|[>*+-])[ \t]+(.*)$/gm, (line, marker, body) =>
      /^[>+-]$/.test(marker) && startsWithQuantity(body) ? line : body,
    )
    .replace(/\s+/g, " ")
    .trim();
}

function findingsIn(answer: ReviewMessage) {
  const findings = isRecord(answer.content) ? answer.content.findings : undefined;
  if (!Array.isArray(findings) || findings.length > maxFindings) {
    throw new InvalidTrace(`Answer ${answer.message_id} must contain a findings array with up to ${maxFindings} items.`);
  }
  const items = new Map<string, Finding>();
  for (const finding of findings) {
    if (!isRecord(finding)) throw new InvalidTrace(`Answer ${answer.message_id} contains an invalid finding.`);
    const { item_id, conclusion, recommended_action = "" } = finding;
    if (typeof item_id !== "string" || !item_id.trim() || item_id.length > 128 || items.has(item_id) ||
        typeof conclusion !== "string" || !conclusion.trim() || typeof recommended_action !== "string") {
      throw new InvalidTrace(`Answer ${answer.message_id} requires unique item IDs, non-empty conclusions and text recommendations.`);
    }
    items.set(item_id, { conclusion, recommendedAction: recommended_action });
  }
  return items;
}

export function readReviewTrace(input: unknown): { messages: ReviewMessage[]; baseline: Baseline } {
  if (!Array.isArray(input) || input.length < 2 || input.length > maxMessages) {
    throw new InvalidTrace(`Send a JSON array with 2–${maxMessages} messages.`);
  }
  const ids = new Set<string>();
  const messages = input.map((entry: unknown): ReviewMessage => {
    if (!isRecord(entry)) throw new InvalidTrace("Every message must be an object.");
    const { message_id, role, content } = entry;
    const validRole = roles.find((candidate) => candidate === role);
    if (typeof message_id !== "string" || !message_id.trim() || message_id.length > 128 || ids.has(message_id)) {
      throw new InvalidTrace("Messages require unique, non-empty message IDs of up to 128 characters.");
    }
    if (!validRole || (typeof content !== "string" && !isRecord(content) && !Array.isArray(content))) {
      throw new InvalidTrace(`Message ${message_id} needs a supported role and string, object, or array content.`);
    }
    ids.add(message_id);
    return { message_id, role: validRole, content: decodeContent(content) };
  });

  const answers = messages.filter(({ role, content }) =>
    role === "assistant" && isRecord(content) && Object.hasOwn(content, "findings"),
  );
  if (answers.length < 2) throw new InvalidTrace("Include two assistant answers containing findings.");
  const [earlier, final] = answers.slice(-2);
  const earlierItems = findingsIn(earlier);
  const finalItems = findingsIn(final);
  const changes: BaselineChange[] = [];

  for (const itemId of new Set([...earlierItems.keys(), ...finalItems.keys()])) {
    const before = earlierItems.get(itemId) ?? null;
    const after = finalItems.get(itemId) ?? null;
    const fields: Field[] = [];
    if (!before) {
      fields.push("added");
    } else if (!after) {
      fields.push("removed");
    } else {
      for (const field of ["conclusion", "recommendedAction"] as const) {
        if (formatForComparison(before[field]) !== formatForComparison(after[field])) fields.push(field);
      }
    }
    if (fields.length) changes.push({ itemId, before, after, fields });
  }

  return {
    messages,
    baseline: { earlierMessageId: earlier.message_id, finalMessageId: final.message_id, changes },
  };
}

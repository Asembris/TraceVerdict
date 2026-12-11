export type Message = {
  message_id: string;
  role: string;
  content: unknown;
};

type LineRange = {
  first: number;
  last: number;
};

export type CuratedClaim = {
  itemId: string;
  taskId: string;
  earlierId: string;
  requestId: string;
  resultId: string;
  finalId: string;
  excerpts: (LineRange & { label: string })[];
};

function requireTrace(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(`Invalid trace: ${reason}`);
}

function readObject(value: unknown, context: string): Record<string, unknown> {
  requireTrace(value !== null && typeof value === "object" && !Array.isArray(value), context);
  return value as Record<string, unknown>;
}

function parseObject(value: unknown, context: string) {
  requireTrace(typeof value === "string", context);
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(`Invalid trace: ${context} is not valid JSON`);
  }
  return readObject(parsed, context);
}

function readSource(value: unknown, messageId: string) {
  const { source_id, url, sha256, text } = parseObject(value, `source in ${messageId}`);
  requireTrace(
    typeof source_id === "string" && source_id.length > 0 &&
    typeof url === "string" && URL.canParse(url) && new URL(url).protocol === "https:" &&
    typeof sha256 === "string" && /^[a-f0-9]{64}$/.test(sha256) &&
    typeof text === "string" && text.length > 0,
    `source metadata or text in ${messageId}`,
  );
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  requireTrace(
    lines.every((line, index) => /^\d+ /.test(line) && Number(line.split(" ", 1)[0]) === index + 1),
    `numbered lines in ${source_id}`,
  );
  return { id: source_id, url, sha256, text, lines };
}

type Source = ReturnType<typeof readSource>;

function sourceLines(source: Source, { first, last }: LineRange) {
  requireTrace(
    Number.isInteger(first) && Number.isInteger(last) &&
    first >= 1 && first <= last && last <= source.lines.length,
    `lines ${first}–${last} in ${source.id}`,
  );
  return source.lines.slice(first - 1, last).join("\n");
}

function readFindings(message: Message, sources: Source[]) {
  const { findings } = parseObject(message.content, `answer ${message.message_id}`);
  requireTrace(Array.isArray(findings), `findings in ${message.message_id}`);
  const byItem = new Map<string, { conclusion: string; evidenceRefs: string[] }>();

  for (const value of findings) {
    const { item_id, conclusion, evidence_refs } = readObject(value, "finding");
    requireTrace(
      typeof item_id === "string" && item_id.length > 0 && !byItem.has(item_id) &&
      typeof conclusion === "string" && conclusion.length > 0 && Array.isArray(evidence_refs),
      `finding in ${message.message_id}`,
    );
    const evidenceRefs = evidence_refs.map((ref: unknown) => {
      const range = typeof ref === "string" && /^(\S+) lines (\d+)-(\d+)$/.exec(ref);
      requireTrace(range && typeof ref === "string", `citation in ${message.message_id}`);
      const [, id, first, last] = range;
      const source = sources.find((entry) => entry.id === id);
      requireTrace(source, `source ${id} cited by ${message.message_id}`);
      sourceLines(source, { first: Number(first), last: Number(last) });
      return ref;
    });
    byItem.set(item_id, { conclusion, evidenceRefs });
  }
  return byItem;
}

export function readTrace(messages: readonly Message[], claim: CuratedClaim) {
  const byId = new Map<string, Message>();
  for (const message of messages) {
    const { message_id, role } = message;
    requireTrace(
      typeof message_id === "string" && message_id.length > 0 && !byId.has(message_id),
      `missing or duplicate message ID ${message_id}`,
    );
    requireTrace(["developer", "user", "assistant", "tool"].includes(role), `role in ${message_id}`);
    byId.set(message_id, message);
  }

  function messageAt(id: string, role: string) {
    const message = byId.get(id);
    requireTrace(message?.role === role, `expected ${role} message ${id}`);
    return message;
  }

  const task = messageAt(claim.taskId, "user");
  const earlier = messageAt(claim.earlierId, "assistant");
  const request = messageAt(claim.requestId, "assistant");
  const result = messageAt(claim.resultId, "tool");
  const final = messageAt(claim.finalId, "assistant");
  const ordered = [task, earlier, request, result, final].map((message) => messages.indexOf(message));
  requireTrace(ordered.every((index, i) => i === 0 || index > ordered[i - 1]), "curated message order");

  requireTrace(typeof task.content === "string", `task in ${task.message_id}`);
  const separator = task.content.indexOf("\n\n");
  requireTrace(separator > 0, `embedded source in ${task.message_id}`);
  const initial = readSource(task.content.slice(separator + 2), task.message_id);

  const call = readObject(request.content, `tool request ${request.message_id}`);
  const output = readObject(result.content, `tool result ${result.message_id}`);
  requireTrace(
    call.type === "function_call" && call.name === "read_followup" &&
    output.type === "function_call_output" &&
    typeof call.call_id === "string" && call.call_id.length > 0 && call.call_id === output.call_id,
    `tool call ID or result type for ${request.message_id} and ${result.message_id}`,
  );
  const followup = readSource(output.output, result.message_id);
  const args = parseObject(call.arguments, `tool arguments in ${request.message_id}`);
  requireTrace(args.source_id === followup.id && initial.id !== followup.id, "follow-up source ID");

  const earlierFinding = readFindings(earlier, [initial]).get(claim.itemId);
  const finalFinding = readFindings(final, [initial, followup]).get(claim.itemId);
  requireTrace(earlierFinding && finalFinding, `item ${claim.itemId} in both answers`);
  requireTrace(claim.excerpts.length > 0, `evidence for item ${claim.itemId}`);

  return {
    messages,
    request,
    task: { id: task.message_id, text: task.content.slice(0, separator), source: initial },
    earlier: { id: earlier.message_id, ...earlierFinding },
    final: { id: final.message_id, ...finalFinding },
    evidence: {
      id: result.message_id,
      callId: call.call_id,
      source: followup,
      excerpts: claim.excerpts.map((range) => ({ ...range, text: sourceLines(followup, range) })),
    },
  };
}

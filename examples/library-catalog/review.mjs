import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const roles = new Set(["system", "developer", "user", "assistant", "tool"]);
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function adaptTrace(run) {
  if (run?.format !== "library-agent/1" || !Array.isArray(run.turns)) {
    throw new Error("Expected a library-agent/1 capture.");
  }
  const ids = new Set();
  return run.turns.map(({ id, actor, content }) => {
    if (typeof id !== "string" || !id.trim() || ids.has(id) || !roles.has(actor) ||
        (typeof content !== "string" && (typeof content !== "object" || content === null))) {
      throw new Error("The capture has an invalid message or duplicate message ID.");
    }
    ids.add(id);
    return { message_id: id, role: actor, content };
  });
}

function decodedTextContains(content, quote) {
  if (typeof content === "string") {
    if (/^\s*[{\[]/.test(content)) {
      let parsed;
      try { parsed = JSON.parse(content); } catch { /* Plain text can begin with a bracket. */ }
      if (parsed !== undefined) return decodedTextContains(parsed, quote);
    }
    return content.includes(quote);
  }
  return typeof content === "object" && content !== null &&
    Object.values(content).some((value) => decodedTextContains(value, quote));
}

export function verifyQuotes(trace, review) {
  if (!Array.isArray(review?.findings) || !Array.isArray(review.alerts)) {
    throw new Error("The review is missing findings or alerts.");
  }
  const expectedAlerts = review.findings.filter(({ status, verdict }) =>
    status === "verified" && verdict === "contradicted");
  if (!isDeepStrictEqual(review.alerts, expectedAlerts)) {
    throw new Error("Review alerts do not match the verified contradictions.");
  }
  const finalId = review.baseline?.finalMessageId;
  const finalIndex = trace.findIndex(({ message_id }) => message_id === finalId);
  if (finalIndex < 0 || trace[finalIndex].role !== "assistant") {
    throw new Error("The reviewed final message is missing.");
  }
  let verified = 0;
  for (const finding of review.findings) {
    if (finding.finalMessageId !== finalId) throw new Error("A finding refers to a different final answer.");
    if (finding.status !== "verified") continue;
    if (!Array.isArray(finding.evidence)) throw new Error("A verified finding is missing its evidence array.");
    for (const { messageId, quote } of finding.evidence) {
      const index = trace.findIndex(({ message_id }) => message_id === messageId);
      if (index < 0 || index >= finalIndex || typeof quote !== "string" || !quote.trim() ||
          !decodedTextContains(trace[index].content, quote)) {
        throw new Error(`A saved quote could not be verified in message ${messageId} before the final answer.`);
      }
      verified++;
    }
  }
  return verified;
}

function apiBase(value) {
  if (!value || !URL.canParse(value)) throw new Error("Set TRACEVERDICT_URL to the review server origin.");
  const url = new URL(value);
  if (url.username || url.password || url.hash || url.search || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && loopback.has(url.hostname)))) {
    throw new Error("TRACEVERDICT_URL must be an HTTPS origin or a loopback HTTP origin.");
  }
  return url;
}

export async function connectReview({ baseUrl, shareUrl, token, request = fetch }) {
  if (!token?.trim()) throw new Error("Set REVIEW_API_TOKEN for authorized custom traces.");
  const base = apiBase(baseUrl);
  const endpoint = new URL("/api/review", base);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  if (shareUrl) {
    if (!URL.canParse(shareUrl)) throw new Error("TRACEVERDICT_PREVIEW_URL is invalid.");
    const share = new URL(shareUrl);
    if (share.origin !== base.origin || share.protocol !== "https:" || share.username || share.password ||
        !share.searchParams.get("_vercel_share")) {
      throw new Error("TRACEVERDICT_PREVIEW_URL must be a share link for the configured Preview origin.");
    }
    const access = await request(share, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(15000) });
    const cookie = access.headers.getSetCookie().map((item) => item.split(";", 1)[0])
      .find((item) => item.startsWith("_vercel_jwt="));
    if (!cookie) throw new Error(`Vercel did not grant Preview access (HTTP ${access.status}).`);
    headers.Cookie = cookie;
  }
  const send = (body, timeout = 130000) => request(endpoint, {
    method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(timeout),
  });
  // An empty trace reaches input validation only after bearer authorization. It cannot start a model call.
  const check = await send("[]", 15000);
  const result = await check.json().catch(() => null);
  if (check.status !== 400 || result?.error?.code !== "invalid_trace") {
    throw new Error(`Review authorization or Preview access failed before generation (HTTP ${check.status}).`);
  }
  return { endpoint: endpoint.href, target: loopback.has(base.hostname) ? "local" : "deployed", send };
}

function startAgent() {
  const env = { ...process.env };
  delete env.REVIEW_API_TOKEN;
  delete env.TRACEVERDICT_PREVIEW_URL;
  delete env.TRACEVERDICT_URL;
  const tlsFlags = process.execArgv.filter((arg) => arg === "--use-system-ca");
  const child = spawnSync(process.execPath, [...tlsFlags, fileURLToPath(new URL("agent.mjs", import.meta.url))], {
    env, encoding: "utf8", maxBuffer: 128 * 1024, timeout: 330000, windowsHide: true,
  });
  if (child.error || child.status !== 0) {
    throw new Error(`Standalone catalog agent failed. ${child.stderr?.trim() || child.error?.code || "No capture was returned."}`);
  }
  return JSON.parse(child.stdout);
}

async function live(config) {
  if (!process.env.OPENAI_API_KEY?.trim()) throw new Error("Set OPENAI_API_KEY for the standalone catalog agent.");
  const client = await connectReview(config);
  const startAgentAt = performance.now();
  const run = startAgent();
  const agentMs = Math.round(performance.now() - startAgentAt);
  const trace = adaptTrace(run);
  const payload = JSON.stringify(trace);
  const bytes = Buffer.byteLength(payload);
  const agentUsd = run.calls.reduce((sum, { estimatedUsd }) => sum + estimatedUsd, 0);
  const reviewReserve = ((bytes * 2 + 8192) * 8 + 8000 * 40) / 1_000_000;
  if (bytes > 32 * 1024 || agentUsd + reviewReserve > 2) {
    throw new Error("The trace exceeds the integration's request or spend limit.");
  }
  const startReviewAt = performance.now();
  const response = await client.send(payload);
  const review = await response.json().catch(() => null);
  const reviewHttpMs = Math.round(performance.now() - startReviewAt);
  if (!response.ok || !review?.provider?.usage) {
    throw new Error(`TraceVerdict review failed (HTTP ${response.status}${review?.error?.code ? `, ${review.error.code}` : ""}).`);
  }
  const verifiedQuotes = verifyQuotes(trace, review);
  const { inputTokens, cachedInputTokens, outputTokens } = review.provider.usage;
  const cached = cachedInputTokens ?? 0;
  if (!Number.isInteger(inputTokens) || !Number.isInteger(outputTokens)) {
    throw new Error("The review has no metered token usage.");
  }
  const reviewUsd = ((inputTokens - cached) * 8 + cached * 0.4 + outputTokens * 40) / 1_000_000;
  return {
    format: "traceverdict-catalog-receipt/1", capturedAt: new Date().toISOString(),
    target: client.target, endpoint: client.endpoint, task: run.task, isbn: run.isbn,
    sources: run.sources, trace, review, agentCalls: run.calls,
    latencyMs: { agent: agentMs, reviewHttp: reviewHttpMs, reviewProvider: review.provider.latencyMs },
    estimatedUsd: { agent: agentUsd, review: reviewUsd, total: agentUsd + reviewUsd }, verifiedQuotes,
  };
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    let receipt;
    if (args.length === 1 && args[0] === "--offline") {
      receipt = JSON.parse(readFileSync(new URL("receipt.json", import.meta.url), "utf8"));
      if (receipt.format !== "traceverdict-catalog-receipt/1" || verifyQuotes(receipt.trace, receipt.review) !== receipt.verifiedQuotes) {
        throw new Error("The saved receipt's quote check did not match.");
      }
    } else if (!args.length) {
      receipt = await live({
        baseUrl: process.env.TRACEVERDICT_URL,
        shareUrl: process.env.TRACEVERDICT_PREVIEW_URL,
        token: process.env.REVIEW_API_TOKEN,
      });
    } else {
      throw new Error("Use review.mjs or review.mjs --offline.");
    }
    console.log(JSON.stringify(receipt, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

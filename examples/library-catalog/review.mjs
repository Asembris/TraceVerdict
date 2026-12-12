import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { matchesEvidence, readEvidence } from "../../review-evidence.ts";
import { decodeContent } from "../../review-trace.ts";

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

export function verifyCitations(trace, review) {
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
  const verified = { verifiedQuotes: 0, verifiedFields: 0 };
  for (const finding of review.findings) {
    if (finding.finalMessageId !== finalId) throw new Error("A finding refers to a different final answer.");
    if (finding.status !== "verified") continue;
    if (!Array.isArray(finding.evidence)) throw new Error("A verified finding is missing its evidence array.");
    for (const raw of finding.evidence) {
      const ref = readEvidence(raw);
      const index = trace.findIndex(({ message_id }) => message_id === ref?.messageId);
      if (!ref || index < 0 || index >= finalIndex || !matchesEvidence(decodeContent(trace[index].content), ref)) {
        throw new Error(`A saved citation could not be verified in message ${ref?.messageId ?? "unknown"} before the final answer.`);
      }
      verified["quote" in ref ? "verifiedQuotes" : "verifiedFields"]++;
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
  delete env.NVIDIA_API_KEY;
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

// The recorded rates apply only to Astra. Unknown spend must not be reported as zero.
export function estimateReviewUsd(provider) {
  if ((provider.name ?? "openai") !== "openai" || provider.model !== "gpt-6.2-astra") return null;
  const { inputTokens, cachedInputTokens, outputTokens } = provider.usage;
  const cached = cachedInputTokens ?? 0;
  if (!Number.isInteger(inputTokens) || !Number.isInteger(outputTokens)) {
    throw new Error("The review has no metered token usage.");
  }
  return ((inputTokens - cached) * 8 + cached * 0.4 + outputTokens * 40) / 1_000_000;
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
  const verified = verifyCitations(trace, review);
  const reviewUsd = estimateReviewUsd(review.provider);
  return {
    format: "traceverdict-catalog-receipt/1", capturedAt: new Date().toISOString(),
    target: client.target, endpoint: client.endpoint, task: run.task, isbn: run.isbn,
    sources: run.sources, trace, review, agentCalls: run.calls,
    latencyMs: { agent: agentMs, reviewHttp: reviewHttpMs, reviewProvider: review.provider.latencyMs },
    estimatedUsd: { agent: agentUsd, review: reviewUsd, total: reviewUsd === null ? null : agentUsd + reviewUsd }, ...verified,
  };
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    let receipt;
    if (args.length <= 2 && args[0] === "--offline") {
      receipt = JSON.parse(readFileSync(args[1] ?? new URL("receipt.json", import.meta.url), "utf8"));
      if (receipt.format !== "traceverdict-catalog-receipt/1") throw new Error("Unknown catalog receipt format.");
      const verified = verifyCitations(receipt.trace, receipt.review);
      if (verified.verifiedQuotes !== receipt.verifiedQuotes || verified.verifiedFields !== (receipt.verifiedFields ?? 0)) {
        throw new Error("The saved receipt's citation counts did not match.");
      }
    } else if (!args.length) {
      receipt = await live({
        baseUrl: process.env.TRACEVERDICT_URL,
        shareUrl: process.env.TRACEVERDICT_PREVIEW_URL,
        token: process.env.REVIEW_API_TOKEN,
      });
    } else {
      throw new Error("Use review.mjs or review.mjs --offline [receipt-path].");
    }
    console.log(JSON.stringify(receipt, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

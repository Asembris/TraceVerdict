import { timingSafeEqual } from "node:crypto";
import { examples } from "./examples.ts";
import { isRecord } from "./review-trace.ts";

export type DemoExample = keyof typeof examples;

export function demoExample(input: unknown): DemoExample | undefined {
  if (!isRecord(input) || Object.keys(input).length !== 1) return undefined;
  const key = input.example;
  return typeof key === "string" && Object.hasOwn(examples, key) ? key as DemoExample : undefined;
}

export function mayReviewTrace(authorization: string | null, token: string | undefined) {
  if (!token || !authorization) return false;
  const expected = Buffer.from(`Bearer ${token}`);
  const actual = Buffer.from(authorization);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const maxPublicCalls = 3;
const reservation = `
  local used = tonumber(redis.call("GET", KEYS[1]) or "0")
  if used >= tonumber(ARGV[1]) then return 0 end
  redis.call("INCR", KEYS[1])
  return 1
`;

// Keep one counter for both examples and all preview instances. Reserve before spending.
export async function reservePublicReview(
  signal: AbortSignal,
  {
    url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL,
    token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN,
    request = fetch,
  } = {},
) {
  if (!url || !token || !URL.canParse(url) || new URL(url).protocol !== "https:") {
    throw new Error("The public review budget is unconfigured.");
  }
  const response = await request(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    body: JSON.stringify(["EVAL", reservation, 1, "traceverdict:m3:public-review-calls", maxPublicCalls]),
  });
  if (!response.ok) throw new Error("The quota store rejected the reservation.");
  const body: unknown = await response.json();
  if (!isRecord(body) || (body.result !== 0 && body.result !== 1)) {
    throw new Error("The quota store did not return a reservation.");
  }
  return body.result === 1;
}

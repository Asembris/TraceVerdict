import { handleReview } from "../../../review-api.ts";

export const runtime = "nodejs";
export const maxDuration = 120;

export function POST(request: Request) {
  return handleReview(request);
}

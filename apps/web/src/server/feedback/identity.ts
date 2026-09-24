import { createHmac } from "node:crypto";

/**
 * Produce a stable, non-reversible pacing key without retaining a raw client address.
 * Vercel supplies the left-most forwarded address; local/direct requests share a deliberately
 * conservative fallback key instead of bypassing the limit.
 */
export function feedbackRateLimitKey(
  request: Request,
  authorId: string | null,
  secret: string,
): string {
  const forwarded = request.headers.get("x-forwarded-for")
    ?.split(",", 1)[0]
    ?.trim();
  const identity = authorId === null
    ? `anonymous:${forwarded && forwarded.length <= 100 ? forwarded : "unknown"}`
    : `author:${authorId}`;
  return createHmac("sha256", secret).update(identity).digest("hex");
}

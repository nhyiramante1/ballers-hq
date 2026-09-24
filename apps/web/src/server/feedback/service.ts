import { feedbackSubmissions, type Db } from "@campus-ball/db";
import type { FeedbackReceipt, SubmitFeedbackInput } from "@campus-ball/shared";
import { and, eq, gte, sql } from "drizzle-orm";

import { ApiError } from "../errors";
import { acceptableText } from "../moderation/name-filter";

export const FEEDBACK_RATE_LIMIT_MS = 20 * 60 * 1_000;

function bucketStart(now: Date): Date {
  return new Date(Math.floor(now.getTime() / FEEDBACK_RATE_LIMIT_MS) * FEEDBACK_RATE_LIMIT_MS);
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown; constraint?: unknown; constraint_name?: unknown };
  if (candidate.code === "23505" &&
      (candidate.constraint === "feedback_submissions_rate_bucket_idx" ||
        candidate.constraint_name === "feedback_submissions_rate_bucket_idx")) return true;
  return "cause" in error && isUniqueViolation((error as { cause?: unknown }).cause);
}

export async function submitFeedback(db: Db, args: {
  authorId: string | null;
  input: SubmitFeedbackInput;
  rateLimitKey: string;
  now?: Date;
}): Promise<FeedbackReceipt> {
  const now = args.now ?? new Date();
  const recentSince = new Date(now.getTime() - FEEDBACK_RATE_LIMIT_MS);
  try {
    return await db.transaction(async (tx) => {
      // Feedback is deliberately low-volume. Serialising this table makes the rolling-window
      // read and write atomic even when concurrent requests straddle fixed bucket boundaries;
      // the unique bucket index remains a second line of defence for same-bucket races.
      await tx.execute(sql`lock table ${feedbackSubmissions} in share row exclusive mode`);
      const [recent] = await tx.select({ id: feedbackSubmissions.id })
        .from(feedbackSubmissions)
        .where(and(
          eq(feedbackSubmissions.rateLimitKey, args.rateLimitKey),
          gte(feedbackSubmissions.createdAt, recentSince),
        ))
        .limit(1);
      if (recent) {
        throw new ApiError("rate_limited", "Wait a little before sending more feedback");
      }

      const [created] = await tx.insert(feedbackSubmissions).values({
        authorId: args.authorId,
        text: acceptableText(args.input.text, "Feedback"),
        appVersion: args.input.appVersion,
        platform: args.input.platform,
        rateLimitKey: args.rateLimitKey,
        rateLimitBucket: bucketStart(now),
        createdAt: now,
      }).returning({ id: feedbackSubmissions.id, createdAt: feedbackSubmissions.createdAt });
      if (!created) throw new Error("Feedback insert returned no row");
      return { id: created.id, createdAt: created.createdAt.toISOString() };
    });
  } catch (error) {
    // Keep the named unique bucket as defence in depth and preserve the public pacing response.
    if (isUniqueViolation(error)) {
      throw new ApiError("rate_limited", "Wait a little before sending more feedback");
    }
    throw error;
  }
}

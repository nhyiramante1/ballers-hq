import { feedbackReceiptSchema, submitFeedbackInput } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";

import { env } from "@/lib/env";
import { apiResponse, optionalUserId, parseJson } from "@/server/http";
import { feedbackRateLimitKey } from "@/server/feedback/identity";
import { submitFeedback } from "@/server/feedback/service";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const authorId = await optionalUserId(request);
    return feedbackReceiptSchema.parse(await submitFeedback(getDb(), {
      authorId,
      input: await parseJson(request, submitFeedbackInput),
      rateLimitKey: feedbackRateLimitKey(request, authorId, env.authSecret),
    }));
  });
}

import { applyReferralInputSchema, referralSummarySchema } from '@campus-ball/shared';
import { apiResponse, parseJson, requireUserId } from '@/server/http';
import { createReferralService } from '@/server/referrals/service';
import { getDb } from '@campus-ball/db';
import { notifyRecruitQualified } from '@/server/push/recruiting-events';
import { bestEffortApnsSender } from '@/server/push/runtime';

export async function GET(request: Request) {
  return apiResponse(async () => referralSummarySchema.parse(
    await createReferralService().summary(await requireUserId(request))));
}
export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { code } = await parseJson(request, applyReferralInputSchema);
    const db = getDb();
    const summary = await createReferralService(db).apply(userId, code);
    await notifyRecruitQualified(db, bestEffortApnsSender(), userId);
    return referralSummarySchema.parse(summary);
  });
}

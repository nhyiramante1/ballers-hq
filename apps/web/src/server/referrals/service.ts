import { randomInt } from 'node:crypto';
import { getDb, profiles, referralProfiles, users, type Db } from '@campus-ball/db';
import { eq, sql } from 'drizzle-orm';
import type { ReferralSummary } from '@campus-ball/shared/contract';
import { REFERRAL_ALPHABET, normalizeReferralCode, referralWindowOpen } from '@campus-ball/shared/referrals';
import { ApiError } from '../errors';
import { prepareRecruitQualification, recordRecruitQualification } from './reward-notice';
import { retryPostgresDeadlock } from '../account/delete';

const unavailable: ReferralSummary = { available: false, code: null, qualifiedCount: 0, canApply: false, attributed: false };

export function createReferralService(db: Db = getDb(), generate = () =>
  Array.from({ length: 6 }, () => REFERRAL_ALPHABET[randomInt(REFERRAL_ALPHABET.length)]).join('')) {
  async function ready(userId: string): Promise<boolean> {
    const [row] = await db.select({ ready: sql<boolean>`to_jsonb(${profiles}) ? 'referral_code'
      and to_regclass('public.referrals') is not null` }).from(profiles).where(eq(profiles.userId, userId));
    return row?.ready === true;
  }
  async function summary(userId: string): Promise<ReferralSummary> {
    if (!await ready(userId)) return unavailable;
    const [profile] = await db.select({ code: referralProfiles.referralCode }).from(referralProfiles).where(eq(referralProfiles.userId, userId));
    let code = profile?.code ?? null;
    for (let attempt = 0; attempt < 10 && !code; attempt++) {
      const [row] = await db.select({ code: sql<string | null>`allocate_referral_code(${userId}::uuid, ${generate()})` }).from(users).where(eq(users.id, userId));
      code = row?.code ?? null;
    }
    if (!code) throw new ApiError('validation_failed', 'Could not create your invite code. Please try again.');
    const [row] = await db.select({
      createdAt: users.createdAt,
      attributed: sql<boolean>`exists(select 1 from referrals r where r.referred_user_id = ${userId}::uuid)`,
      count: sql<number>`(select count(*)::integer from referrals r join profiles p on p.user_id = r.referred_user_id
        where r.referrer_user_id = ${userId}::uuid and r.qualified_at is not null and p.suspended_at is null
        and exists(select 1 from accounts a where a.user_id = p.user_id))`,
    }).from(users).where(eq(users.id, userId));
    if (!row) throw new ApiError('not_found', 'Account not found.');
    return { available: true, code, qualifiedCount: row.count, attributed: row.attributed,
      canApply: !row.attributed && referralWindowOpen(row.createdAt, new Date()) };
  }
  return {
    summary,
    async apply(userId: string, rawCode: string): Promise<ReferralSummary> {
      if (!await ready(userId)) return unavailable;
      const status = await retryPostgresDeadlock(() => db.transaction(async tx => {
        const code = normalizeReferralCode(rawCode) ?? '';
        const qualification = await prepareRecruitQualification(tx, userId, code);
        const [row] = await tx.select({ status: sql<string>`apply_referral(${userId}::uuid, ${code})` })
          .from(referralProfiles).where(eq(referralProfiles.userId, userId));
        if (row?.status === 'ok') await recordRecruitQualification(tx, qualification);
        // Refusals still COMMIT the existing SQL rate-limit update before mapping to an API error.
        return row?.status;
      }));
      if (status === 'rate_limited') throw new ApiError('rate_limited', 'Too many invite-code attempts. Try again in 20 minutes.');
      if (status === 'already_set') throw new ApiError('validation_failed', 'Your inviter is already saved and cannot be changed.');
      if (status === 'expired') throw new ApiError('forbidden', 'Invite codes can only be added in your first 7 days.');
      if (status !== 'ok') throw new ApiError('validation_failed', status === 'self' ? 'You cannot use your own invite code.' : 'That invite code is not available.');
      return summary(userId);
    },
  };
}
